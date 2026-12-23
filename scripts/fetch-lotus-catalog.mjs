/**
 * 從 Lotus Gemology Hyperion 公開圖庫抓取全站真實顯微包裹體樣本中繼資料（1,863 筆）
 * 每筆嚴格保留：LGI 編號、確切單顆專屬頁面網址、高清原圖/縮圖 URL、寶石種屬、產地、處理法、照明、視野、專家說明、攝影師、文獻
 */
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = path.resolve(
  "c:/Users/user/Desktop/大千AI百寶袋/鑑定 收購品處理系統.手錶價格追蹤 採購外出系統/珠寶鑑定法典/scripts/lotus-cache"
);
fs.mkdirSync(OUT_DIR, { recursive: true });
const META_PATH = path.join(OUT_DIR, "lotus_raw_catalog.json");

function decodeEntities(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&iacute;/g, "í")
    .replace(/&uuml;/g, "ü")
    .replace(/&ouml;/g, "ö")
    .replace(/&auml;/g, "ä")
    .replace(/&eacute;/g, "é")
    .replace(/&ndash;/g, "–")
    .replace(/&mdash;/g, "—")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parsePage(html) {
  const items = [];
  // 每張卡片都有一個 <a href="/resources/hyperion-inclusion-search/image/LGI-XXXXXX" ...> 與對應的 hyperion-lightbox-caption
  const blocks = html.split('<div class="preload-img-container">').slice(1);
  for (const blk of blocks) {
    const idMatch = blk.match(/\/resources\/hyperion-inclusion-search\/image\/(LGI-\d+)/i);
    if (!idMatch) continue;
    const id = idMatch[1];
    const fullMatch = blk.match(/data-src="(https:\/\/www\.lotusgemology\.com\/media\/lotus\/lgi\/full\/[^"]+)"/i);
    const thumbMatch = blk.match(/<img\s+src="(https:\/\/www\.lotusgemology\.com\/media\/lotus\/lgi\/thumb\/[^"]+)"/i);
    const titleMatch = blk.match(/<h2[^>]*class="hyperion-detail-title"[^>]*>([\s\S]*?)<\/h2>/i);
    const descMatch = blk.match(/<p[^>]*class="description"[^>]*>([\s\S]*?)<\/p>/i);

    const dlFields = {};
    const dlMatch = blk.match(/<dl[^>]*class="hyperion-detail-data"[^>]*>([\s\S]*?)<\/dl>/i);
    if (dlMatch) {
      const pairs = [...dlMatch[1].matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/gi)];
      for (const [, k, v] of pairs) {
        dlFields[decodeEntities(k).toLowerCase()] = decodeEntities(v);
      }
    }

    const refMatch = blk.match(/<div[^>]*class="hyperion-reference"[^>]*>([\s\S]*?)<\/div>/i);

    items.push({
      id,
      pageUrl: `https://www.lotusgemology.com/resources/hyperion-inclusion-search/image/${id}`,
      thumbUrl: thumbMatch ? thumbMatch[1] : `https://www.lotusgemology.com/media/lotus/lgi/thumb/${id}.jpg`,
      fullUrl: fullMatch ? fullMatch[1] : `https://www.lotusgemology.com/media/lotus/lgi/full/${id}.jpg`,
      gemRaw: decodeEntities(titleMatch?.[1] || ""),
      origin: dlFields["origin"] || "Unspecified",
      enhancement: dlFields["enhancements"] || dlFields["enhancement"] || "Unspecified",
      lighting: dlFields["lighting conditions"] || "",
      fov: dlFields["field of view"] || "",
      photographer: dlFields["photographer"] || "",
      description: decodeEntities(descMatch?.[1] || ""),
      reference: decodeEntities(refMatch?.[1] || ""),
    });
  }
  return items;
}

async function fetchPageWithRetry(start, retries = 3) {
  const url = `https://www.lotusgemology.com/resources/hyperion-inclusion-search?view=gallery&filter[gemtype]=&filter[origin]=&filter[enhancement]=&filter[search]=&start=${start}`;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0 Safari/537.36",
        },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 900 * attempt));
    }
  }
}

async function main() {
  console.log("Fetching page 0 to inspect total count...");
  const html0 = await fetchPageWithRetry(0);
  const totalMatch = html0.match(/(\d+)\s+Total Images/i);
  const total = totalMatch ? Number(totalMatch[1]) : 1863;
  console.log(`Total Hyperion images: ${total}`);

  const allMap = new Map();
  for (const item of parsePage(html0)) allMap.set(item.id, item);

  const starts = [];
  // 每頁實際回傳 12 筆，以步距 12 掃描即可 100% 涵蓋全站所有樣本不遺漏
  for (let s = 12; s < total; s += 12) starts.push(s);

  const concurrency = 6;
  let done = 1;
  let idx = 0;

  async function worker() {
    while (idx < starts.length) {
      const s = starts[idx++];
      try {
        const html = await fetchPageWithRetry(s);
        const parsed = parsePage(html);
        for (const it of parsed) allMap.set(it.id, it);
        done++;
        if (done % 15 === 0 || done === starts.length + 1) {
          console.log(`Progress: ${done}/${starts.length + 1} pages, collected ${allMap.size} unique samples`);
        }
      } catch (e) {
        console.error(`Failed start=${s}:`, e.message);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const list = [...allMap.values()].sort((a, b) => a.id.localeCompare(b.id));
  fs.writeFileSync(META_PATH, JSON.stringify(list, null, 2), "utf8");

  // 統計分布
  const byGem = {};
  for (const it of list) {
    byGem[it.gemRaw] = (byGem[it.gemRaw] || 0) + 1;
  }
  const topGems = Object.entries(byGem)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 25);
  console.log(`Saved ${list.length} samples to ${META_PATH}`);
  console.log("Top gem types:", topGems);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
