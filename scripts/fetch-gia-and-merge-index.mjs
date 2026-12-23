/**
 * Step 3：從 GIA Gems & Gemology 公開文章庫（sitemap-articles/en/0.xml）
 * 抓取鑽石（Diamond）、祖母綠（Emerald）、翡翠（Jadeite）與和田玉（Nephrite）真實顯微實拍原圖（含天然／合成／處理／高危案例），
 * 使用與 Lotus Hyperion 完全相同之 Meta DINOv2-small (q8) 抽取 CLS + MeanPatch 雙向量，
 * 與既有 1,863 筆 Lotus Hyperion 快取向量合併，輸出統一瀏覽器端免 API Key 檢索庫至 public/data/。
 */
import fs from "node:fs";
import path from "node:path";
import { pipeline, env } from "@huggingface/transformers";

const ROOT = path.resolve(
  "c:/Users/user/Desktop/大千AI百寶袋/鑑定 收購品處理系統.手錶價格追蹤 採購外出系統/珠寶鑑定法典"
);
const LOTUS_CACHE = path.join(ROOT, "scripts/lotus-cache");
const GIA_CACHE = path.join(ROOT, "scripts/gia-cache");
const GIA_THUMBS = path.join(GIA_CACHE, "thumbs");
const MERGED_CACHE = path.join(ROOT, "scripts/merged-cache");
const PUBLIC_DATA = path.join(ROOT, "public/data");

fs.mkdirSync(GIA_THUMBS, { recursive: true });
fs.mkdirSync(MERGED_CACHE, { recursive: true });
fs.mkdirSync(PUBLIC_DATA, { recursive: true });

function decodeEntities(s) {
  return (s || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&mdash;|&#8212;/g, "—")
    .replace(/&ndash;|&#8211;/g, "–")
    .replace(/&rsquo;|&#8217;/g, "'")
    .replace(/&lsquo;|&#8216;/g, "'")
    .replace(/&rdquo;|&#8221;/g, '"')
    .replace(/&ldquo;|&#8220;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function l2Normalize(vec) {
  let norm = 0;
  for (let i = 0; i < vec.length; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm) || 1;
  const out = new Float32Array(vec.length);
  for (let i = 0; i < vec.length; i++) out[i] = vec[i] / norm;
  return out;
}

/** 嚴格判定該圖是否為真實顯微實拍／DiamondView（排除光譜圖、圖表、人物、產區照、整顆商品照） */
function isRealPhotomicrograph(caption, imgUrl) {
  const cap = caption.toLowerCase();
  const src = imgUrl.toLowerCase();
  if (!cap || cap.length < 25) return false;
  if (/\.(svg|gif)(\?|$)/i.test(src)) return false;
  if (/logo|icon|banner|campaign|ymal|headshot|portrait|map/i.test(src)) return false;

  // 明確排除非顯微照（光譜、圖表、實驗室設備、採礦現場、人物、表格）
  const rejectRe =
    /\b(spectrum|spectra|ftir|infrared|raman|uv-vis|edxrf|la-icp-ms|pl spectrum|photoluminescence spectr|absorption spectr|plot|graph|chart|diagram|schematic|cross-section|map of|table \d|miners?|mining|mine site|quarry|pit|dealer|market|author|gemologist|instrument|spectrometer|equipment)\b/i;
  if (rejectRe.test(cap)) return false;

  // 明確要求顯微實拍／DiamondView／視野標記
  const strongMicroRe =
    /\b(photomicrograph|field of view|fov\b|diamondview|fluorescence image|phosphorescence image|crossed polar|darkfield|brightfield|oblique illumination|transmitted light|reflected light|fiber-optic|magnified|microscope)\b/i;
  if (strongMicroRe.test(cap)) return true;

  // 次強條件：明確談及內部包裹體、裂隙充填、雷射孔、生長紋，且不能只是「Photo by ...」整顆裸石外拍
  const isWholeStonePhotoOnly = /\bphoto by\b/i.test(cap) && !/\bphotomicrograph\b/i.test(cap) && !/field of view/i.test(cap);
  if (isWholeStonePhotoOnly) return false;

  const inclusionRe =
    /\b(three-phase|two-phase|fluid inclusion|crystal inclusion|needle|cloud|feather|cleavage|fracture-fill|fissure-fill|resin|oil|flux|chevron|graining|laser drill|impregnat|dye|interlocking|fibrous|strain|dislocation|twinning|growth zone|zoning)\b/i;
  return inclusionRe.test(cap);
}

/** 依文章標題、URL 與圖說精確判定目標寶石分類（防止「emerald in quartz」或「beryllonite」誤分類！） */
function detectTargetGem(url, title, caption, hintCategory) {
  const u = url.toLowerCase();
  const t = title.toLowerCase();
  const c = caption.toLowerCase();
  const combined = `${t} ${c}`;

  // 排除非目標宿主（如 beryllonite、beryllium-diffused sapphire、emerald-cut diamond、emerald in quartz）
  if (/\bberyllonite\b|\bberyllium[- ]diffus|\bemerald[- ]cut\b/.test(combined)) {
    if (hintCategory === "emerald") return null;
  }
  if (/in (rock crystal|quartz|topaz|tourmaline|garnet|sapphire|ruby)/i.test(t)) {
    if (hintCategory === "emerald" || hintCategory === "diamond") return null;
  }

  if (hintCategory === "nephrite" || (/\bnephrite\b/.test(combined) && !/\bjadeite\b/.test(c))) {
    return { gemCategory: "nephrite", gemRaw: "Nephrite Jade (GIA G&G)", gemZh: "和田玉／軟玉" };
  }
  if (hintCategory === "jadeite" || /\bjadeite\b|\bfei cui\b|\bomphacite\b/.test(combined)) {
    if (/\bomphacite\b/.test(combined)) {
      return { gemCategory: "jadeite", gemRaw: "Omphacite Jade / Fei Cui (GIA G&G)", gemZh: "翡翠（綠輝石／墨翠）" };
    }
    if (/\bhydrogrossular\b|\bquartzite\b|\bserpentine\b|\bimitation\b|\bsimulant\b/.test(combined)) {
      return { gemCategory: "jadeite", gemRaw: "Jadeite Simulant / Imitation (GIA G&G)", gemZh: "翡翠仿品對照" };
    }
    return { gemCategory: "jadeite", gemRaw: "Jadeite / Fei Cui (GIA G&G)", gemZh: "翡翠" };
  }
  if (hintCategory === "emerald" || /\bemerald\b/.test(combined)) {
    if (/\btrapiche\b/.test(combined)) {
      return { gemCategory: "emerald", gemRaw: "Trapiche Emerald (GIA G&G)", gemZh: "達碧茲祖母綠" };
    }
    if (/\bsynthetic\b|\blaboratory-grown\b|\bhydrothermal\b|\bflux[- ]grown\b/.test(combined)) {
      return { gemCategory: "emerald", gemRaw: "Synthetic Emerald (GIA G&G)", gemZh: "合成祖母綠" };
    }
    return { gemCategory: "emerald", gemRaw: "Emerald (GIA G&G)", gemZh: "祖母綠" };
  }
  if (hintCategory === "diamond" || /\bdiamond\b/.test(combined)) {
    if (/\bcvd\b/.test(combined) && /\bsynthetic|laboratory-grown|lab-grown|grown\b/.test(combined)) {
      return { gemCategory: "diamond", gemRaw: "CVD Laboratory-Grown Diamond (GIA G&G)", gemZh: "CVD 合成鑽石" };
    }
    if (/\bhpht\b/.test(combined) && /\bsynthetic|laboratory-grown|lab-grown|grown\b/.test(combined)) {
      return { gemCategory: "diamond", gemRaw: "HPHT Laboratory-Grown Diamond (GIA G&G)", gemZh: "HPHT 合成鑽石" };
    }
    if (/\bsynthetic\b|\blaboratory-grown\b|\blab-grown\b/.test(combined)) {
      return { gemCategory: "diamond", gemRaw: "Laboratory-Grown Diamond (GIA G&G)", gemZh: "合成鑽石" };
    }
    if (/\bmoissanite\b|\bcubic zirconia\b|\bsimulant\b|\bimitation\b/.test(combined)) {
      return { gemCategory: "diamond", gemRaw: "Diamond Simulant (GIA G&G)", gemZh: "鑽石仿品" };
    }
    return { gemCategory: "diamond", gemRaw: "Diamond (GIA G&G)", gemZh: "鑽石" };
  }
  return null;
}

/** 嚴格判讀 GIA 文章與圖說中的處理／合成／天然狀態 */
function classifyGiaStatus(url, title, caption, gemCategory) {
  const combined = `${url} ${title} ${caption}`.toLowerCase();

  if (
    /\b(synthetic|laboratory-grown|lab-grown|cvd[- ]grown|hpht[- ]grown|flux[- ]grown|hydrothermal|assembled|doublet|triplet|simulant|imitation|man-made)\b/i.test(
      combined
    )
  ) {
    let enh = "Laboratory-Grown / Synthetic";
    if (/\bcvd\b/i.test(combined)) enh = "CVD Synthetic";
    else if (/\bhpht\b/i.test(combined)) enh = "HPHT Synthetic";
    else if (/\bhydrothermal\b/i.test(combined)) enh = "Hydrothermal Synthetic";
    else if (/\bflux\b/i.test(combined)) enh = "Flux-Grown Synthetic";
    else if (/\bsimulant|imitation\b/i.test(combined)) enh = "Simulant / Imitation";
    return { statusTag: "synthetic", statusZh: "合成／人造／仿品", enhancement: enh };
  }

  if (/\b(lead[- ]glass|glass[- ]fill|yehuda|high-ri glass)\b/i.test(combined)) {
    return { statusTag: "lead_glass", statusZh: "玻璃裂隙充填", enhancement: "Glass Fracture-Filled" };
  }

  if (/\b(dyed|dye\b|c[- ]jade|b\+c|coating|coated|surface[- ]coat|painted)\b/i.test(combined)) {
    const isAlsoImpreg = /\b(impregnat|polymer|resin|bleach|b[- ]jade|b\+c)\b/i.test(combined);
    return {
      statusTag: "dyed_coated",
      statusZh: isAlsoImpreg ? "漂白注膠＋染色（B+C／覆膜）" : "染色／覆膜處理",
      enhancement: isAlsoImpreg ? "Bleached, Polymer-Impregnated & Dyed" : "Dyed / Coated",
    };
  }

  if (
    /\b(impregnat|polymer|b[- ]jade|bleach|opticon|epoxy|resin|cedarwood|oiled|oil[- ]fill|clarity[- ]enhanc|fracture[- ]fill|fissure[- ]fill|wax[- ]fill)\b/i.test(
      combined
    ) &&
    !/\b(no oil|unoiled|unfilled|no clarity enhancement|without oil|no impregnation|a[- ]jade|untreated)\b/i.test(combined)
  ) {
    return {
      statusTag: "oil_resin",
      statusZh: gemCategory === "jadeite" ? "酸洗注膠充填（B 貨）" : "裂隙注油／注膠充填",
      enhancement: gemCategory === "jadeite" ? "Polymer-Impregnated (B-Jade)" : "Clarity Enhanced (Oil/Resin)",
    };
  }

  if (/\b(irradiat|radiation|electron[- ]beam|neutron|artificially irradiated)\b/i.test(combined)) {
    return { statusTag: "irradiated", statusZh: "人工輻照／退火改色", enhancement: "Irradiated / Annealed" };
  }

  if (/\b(hpht[- ]treat|hpht[- ]process|hpht[- ]decolor|hpht[- ]enhanc|laser[- ]drill|km[- ]treat|heat[- ]treat|heated)\b/i.test(combined)) {
    const enh = /\blaser[- ]drill/i.test(combined)
      ? "Laser-Drilled / Fracture Cleared"
      : /\bhpht\b/i.test(combined)
      ? "HPHT Treated"
      : "Heat Treated";
    return {
      statusTag: "heated",
      statusZh: /\blaser/i.test(combined) ? "雷射鑽孔淨度處理" : /\bhpht/i.test(combined) ? "HPHT 高溫高壓改色處理" : "熱處理",
      enhancement: enh,
    };
  }

  // Micro-World 或標註天然包裹體研究（未提及人工處理）
  if (/\b(natural|untreated|unheated|no oil|a[- ]jade|microworld|micro-world|-mw-)\b/i.test(combined)) {
    return { statusTag: "natural_unheated", statusZh: "天然（無處理／原礦特徵）", enhancement: "Natural / Unspecified" };
  }

  return { statusTag: "unspecified", statusZh: "天然（處理未載明）", enhancement: "Unspecified" };
}

function detectGiaOrigin(title, caption) {
  const s = `${title} ${caption}`;
  const map = [
    [/Muzo/i, "Colombia (Muzo)", "哥倫比亞木佐（Muzo）"],
    [/Chivor/i, "Colombia (Chivor)", "哥倫比亞契沃爾（Chivor）"],
    [/Colombia/i, "Colombia", "哥倫比亞（Colombia）"],
    [/Kagem|Kafubu|Zambia/i, "Zambia", "尚比亞（Zambia）"],
    [/Panjshir|Afghanistan/i, "Afghanistan (Panjshir)", "阿富汗潘傑希爾（Panjshir）"],
    [/Swat|Pakistan/i, "Pakistan (Swat)", "巴基斯坦史瓦特（Swat）"],
    [/Ethiopia|Shakiso/i, "Ethiopia", "衣索比亞（Ethiopia）"],
    [/Sandawana|Zimbabwe/i, "Zimbabwe (Sandawana)", "辛巴威（Sandawana）"],
    [/Ural|Malyshevo|Russia/i, "Russia", "俄羅斯（Russia）"],
    [/Brazil|Bahia|Itabira|Minas Gerais/i, "Brazil", "巴西（Brazil）"],
    [/Guatemala/i, "Guatemala", "瓜地馬拉（Guatemala）"],
    [/Myanmar|Burma|Hpakan|Hpakant/i, "Myanmar", "緬甸（Myanmar）"],
    [/Xinjiang|Hetian|Guangxi|Qinghai|China/i, "China", "中國（China）"],
    [/Argyle|Australia/i, "Australia (Argyle)", "澳洲（Argyle）"],
    [/Botswana/i, "Botswana", "波札那（Botswana）"],
    [/South Africa/i, "South Africa", "南非（South Africa）"],
    [/Canada/i, "Canada", "加拿大（Canada）"],
    [/India|Golconda/i, "India", "印度（India）"],
    [/Madagascar/i, "Madagascar", "馬達加斯加（Madagascar）"],
  ];
  for (const [re, en, zh] of map) {
    if (re.test(s)) return { origin: en, originZh: zh };
  }
  return { origin: "Unspecified", originZh: "產地未定／通用" };
}

function extractFov(caption) {
  const m = caption.match(/field of view\s+([0-9.,]+\s*(?:mm|cm|µm|μm))/i);
  if (m) return `FOV ${m[1]}`;
  const m2 = caption.match(/magnified\s+([0-9]+×|[0-9]+x)/i);
  if (m2) return m2[1];
  return "";
}

function extractLighting(caption) {
  const hits = [];
  if (/darkfield/i.test(caption)) hits.push("Darkfield");
  if (/brightfield/i.test(caption)) hits.push("Brightfield");
  if (/crossed polar/i.test(caption)) hits.push("Crossed Polars");
  if (/transmitted/i.test(caption)) hits.push("Transmitted");
  if (/reflected/i.test(caption)) hits.push("Reflected");
  if (/fiber-optic/i.test(caption)) hits.push("Fiber-Optic");
  if (/oblique/i.test(caption)) hits.push("Oblique");
  if (/diamondview/i.test(caption)) hits.push("DiamondView UV");
  return hits.join(" / ");
}

function extractPhotographer(caption) {
  const m = caption.match(/(?:Photomicrograph|Image|Photo)\s+by\s+([^.;,]+)/i);
  return m ? m[1].trim() : "GIA Laboratory";
}

function toAbsGiaUrl(src) {
  if (!src) return "";
  if (src.startsWith("http://") || src.startsWith("https://")) return src;
  if (src.startsWith("//")) return `https:${src}`;
  return `https://www.gia.edu${src.startsWith("/") ? "" : "/"}${src}`;
}

async function scrapeGiaArticles() {
  console.log("Fetching GIA Gems & Gemology sitemap...");
  const xml = await (await fetch("https://www.gia.edu/sitemap-articles/en/0.xml")).text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => m[1])
    .filter((u) => u.includes("/gems-gemology/"));

  // 分類挑出高價值文章候選清單
  const targets = [];
  const seenUrl = new Set();
  const pushTarget = (url, hint) => {
    if (seenUrl.has(url)) return;
    seenUrl.add(url);
    targets.push({ url, hint });
  };

  // 1. 全部翡翠／綠輝石／軟玉 G&G 文章
  for (const u of locs) {
    if (/jadeite|fei-cui|omphacite/i.test(u)) pushTarget(u, "jadeite");
  }
  for (const u of locs) {
    if (/nephrite/i.test(u)) pushTarget(u, "nephrite");
  }
  // 2. 全部祖母綠 G&G 文章（排除 emerald-cut 與 beryllium）
  for (const u of locs) {
    if (/\bemerald/i.test(u) && !/beryllium|beryllonite|emerald-cut|emerald-green/i.test(u)) {
      pushTarget(u, "emerald");
    }
  }
  // 3. 全部鑽石 Micro-World 文章（最純淨顯微實拍！）
  for (const u of locs) {
    if (/(microworld|micro-world|-mw-)/i.test(u) && /diamond/i.test(u)) {
      pushTarget(u, "diamond");
    }
  }
  // 4. 高危鑽石 Lab Notes（CVD / HPHT / synthetic / laboratory-grown / glass / fracture / laser / irradiated / coated / inclusion）
  const diaLnHighValue = locs.filter(
    (u) =>
      /(-ln-|labnotes|lab-notes)/i.test(u) &&
      /diamond/i.test(u) &&
      /(cvd|hpht|synthetic|laboratory-grown|lab-grown|glass|fracture|filled|laser|irradiat|coated|inclusion|cloud|clarity|treated|diamondview)/i.test(
        u
      )
  );
  for (const u of diaLnHighValue.slice(0, 75)) {
    pushTarget(u, "diamond");
  }

  console.log(`Target GIA G&G articles to scan: ${targets.length}`);

  const extracted = [];
  const seenImg = new Set();
  let cursor = 0;
  let scanned = 0;

  async function worker() {
    while (cursor < targets.length) {
      const { url, hint } = targets[cursor++];
      try {
        const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
        if (!res.ok) continue;
        const html = await res.text();
        const rawTitle = (html.match(/<title>([^<]+)<\/title>/i) || [])[1] || "";
        const title = decodeEntities(rawTitle.replace(/\s*\|\s*Gems\s*&(?:amp;)?\s*Gemology.*$/i, ""));

        const figMatches = [...html.matchAll(/<figure[\s\S]*?<\/figure>/gi)];
        let perArticleCount = 0;
        for (const fm of figMatches) {
          if (perArticleCount >= 4) break; // 每篇文章最多收 4 張顯微照避免單篇過度集中
          const block = fm[0];
          const srcMatch = block.match(/<img[^>]+src=["']([^"']+)["']/i);
          const capMatch = block.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i);
          if (!srcMatch || !capMatch) continue;
          const imgUrl = toAbsGiaUrl(srcMatch[1]);
          if (seenImg.has(imgUrl)) continue;
          const caption = decodeEntities(capMatch[1].replace(/<[^>]+>/g, " "));
          if (!isRealPhotomicrograph(caption, imgUrl)) continue;

          const gemInfo = detectTargetGem(url, title, caption, hint);
          if (!gemInfo) continue;

          const statusInfo = classifyGiaStatus(url, title, caption, gemInfo.gemCategory);
          const origInfo = detectGiaOrigin(title, caption);

          seenImg.add(imgUrl);
          perArticleCount++;
          extracted.push({
            pageUrl: url,
            thumbUrl: imgUrl,
            fullUrl: imgUrl,
            sourceLab: "GIA G&G",
            gemCategory: gemInfo.gemCategory,
            gemRaw: gemInfo.gemRaw,
            gemZh: gemInfo.gemZh,
            origin: origInfo.origin,
            originZh: origInfo.originZh,
            enhancement: statusInfo.enhancement,
            statusTag: statusInfo.statusTag,
            statusZh: statusInfo.statusZh,
            lighting: extractLighting(caption),
            fov: extractFov(caption),
            photographer: extractPhotographer(caption),
            description: `${title} — ${caption}`,
            reference: `GIA Gems & Gemology: ${title}`,
          });
        }
      } catch {
        // skip transient errors
      }
      scanned++;
      if (scanned % 40 === 0 || scanned === targets.length) {
        console.log(`[GIA Scan] ${scanned}/${targets.length} articles -> ${extracted.length} photomicrographs`);
      }
    }
  }

  await Promise.all(Array.from({ length: 8 }, () => worker()));

  // 給予乾淨編號 GIA-DIA-0001 / GIA-EME-0001 / GIA-JAD-0001 / GIA-NEP-0001
  const counters = { diamond: 0, emerald: 0, jadeite: 0, nephrite: 0 };
  const prefixMap = { diamond: "DIA", emerald: "EME", jadeite: "JAD", nephrite: "NEP" };
  for (const item of extracted) {
    counters[item.gemCategory] = (counters[item.gemCategory] || 0) + 1;
    const pfx = prefixMap[item.gemCategory] || "GEM";
    item.id = `GIA-${pfx}-${String(counters[item.gemCategory]).padStart(4, "0")}`;
  }

  console.log("GIA Photomicrograph breakdown:", counters, "Total:", extracted.length);
  fs.writeFileSync(path.join(GIA_CACHE, "gia_raw_catalog.json"), JSON.stringify(extracted, null, 2), "utf8");
  return extracted;
}

async function downloadGiaThumbs(items) {
  let idx = 0;
  let downloaded = 0;
  let cached = 0;
  let failed = 0;

  async function worker() {
    while (idx < items.length) {
      const item = items[idx++];
      const fp = path.join(GIA_THUMBS, `${item.id}.jpg`);
      if (fs.existsSync(fp) && fs.statSync(fp).size > 3000) {
        cached++;
        continue;
      }
      let ok = false;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const res = await fetch(item.thumbUrl, {
            headers: { "User-Agent": "Mozilla/5.0", Referer: "https://www.gia.edu/" },
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const ct = res.headers.get("content-type") || "";
          if (!ct.includes("image")) throw new Error(`Non-image ${ct}`);
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.length < 3000) throw new Error("Too small");
          fs.writeFileSync(fp, buf);
          downloaded++;
          ok = true;
          break;
        } catch {
          await new Promise((r) => setTimeout(r, 400 * attempt));
        }
      }
      if (!ok) failed++;
      const done = downloaded + cached + failed;
      if (done % 60 === 0 || done === items.length) {
        console.log(`[GIA Download] ${done}/${items.length} (new:${downloaded}, cached:${cached}, fail:${failed})`);
      }
    }
  }

  await Promise.all(Array.from({ length: 10 }, () => worker()));
  return items.filter((item) => {
    const fp = path.join(GIA_THUMBS, `${item.id}.jpg`);
    return fs.existsSync(fp) && fs.statSync(fp).size > 3000;
  });
}

async function embedGiaAndMerge(validGiaItems) {
  console.log(`\nExtracting Meta DINOv2-small (q8) embeddings for ${validGiaItems.length} GIA photomicrographs...`);
  env.allowLocalModels = false;
  const extractor = await pipeline("image-feature-extraction", "Xenova/dinov2-small", { dtype: "q8" });

  const DIM = 384;
  const giaCls = new Float32Array(validGiaItems.length * DIM);
  const giaPatch = new Float32Array(validGiaItems.length * DIM);
  const keptGia = [];
  const t0 = Date.now();

  for (let i = 0; i < validGiaItems.length; i++) {
    const item = validGiaItems[i];
    const fp = path.join(GIA_THUMBS, `${item.id}.jpg`);
    try {
      const out = await extractor(fp);
      const data = out.data;
      const nTokens = out.dims[1];

      const clsRaw = new Float32Array(DIM);
      for (let d = 0; d < DIM; d++) clsRaw[d] = data[d];
      const clsNorm = l2Normalize(clsRaw);

      const patchRaw = new Float32Array(DIM);
      const patchCount = Math.max(1, nTokens - 1);
      for (let t = 1; t < nTokens; t++) {
        const off = t * DIM;
        for (let d = 0; d < DIM; d++) patchRaw[d] += data[off + d];
      }
      for (let d = 0; d < DIM; d++) patchRaw[d] /= patchCount;
      const patchNorm = l2Normalize(patchRaw);

      const idxOut = keptGia.length;
      giaCls.set(clsNorm, idxOut * DIM);
      giaPatch.set(patchNorm, idxOut * DIM);
      keptGia.push(item);
    } catch (e) {
      console.warn(`  Skipped corrupt image ${item.id}: ${e.message}`);
    }

    if ((i + 1) % 50 === 0 || i + 1 === validGiaItems.length) {
      const sec = (Date.now() - t0) / 1000;
      console.log(`[GIA Embed] ${i + 1}/${validGiaItems.length} (${((i + 1) / sec).toFixed(1)} img/s)`);
    }
  }

  const finalGiaCls = giaCls.subarray(0, keptGia.length * DIM);
  const finalGiaPatch = giaPatch.subarray(0, keptGia.length * DIM);
  fs.writeFileSync(path.join(GIA_CACHE, "gia_cls_f32.bin"), Buffer.from(finalGiaCls.buffer, finalGiaCls.byteOffset, finalGiaCls.byteLength));
  fs.writeFileSync(path.join(GIA_CACHE, "gia_patch_f32.bin"), Buffer.from(finalGiaPatch.buffer, finalGiaPatch.byteOffset, finalGiaPatch.byteLength));
  fs.writeFileSync(path.join(GIA_CACHE, "gia_indexed_catalog.json"), JSON.stringify(keptGia), "utf8");

  // =========================================================================
  // 合併 1,863 筆 Lotus Hyperion 快取 ＋ 新增 GIA G&G 樣本
  // =========================================================================
  console.log("\nMerging Lotus Hyperion (1,863) + GIA G&G into unified DINOv2 index...");
  const lotusCatalog = JSON.parse(fs.readFileSync(path.join(LOTUS_CACHE, "lotus_indexed_catalog.json"), "utf8")).map(
    (item) => ({ ...item, sourceLab: "Lotus Hyperion" })
  );
  const lClsBuf = fs.readFileSync(path.join(LOTUS_CACHE, "lotus_cls_f32.bin"));
  const lPatchBuf = fs.readFileSync(path.join(LOTUS_CACHE, "lotus_patch_f32.bin"));
  const lotusCls = new Float32Array(lClsBuf.buffer, lClsBuf.byteOffset, lClsBuf.byteLength / 4);
  const lotusPatch = new Float32Array(lPatchBuf.buffer, lPatchBuf.byteOffset, lPatchBuf.byteLength / 4);

  const mergedCatalog = [...lotusCatalog, ...keptGia];
  const N = mergedCatalog.length;
  const mergedCls = new Float32Array(N * DIM);
  const mergedPatch = new Float32Array(N * DIM);

  mergedCls.set(lotusCls, 0);
  mergedCls.set(finalGiaCls, lotusCatalog.length * DIM);
  mergedPatch.set(lotusPatch, 0);
  mergedPatch.set(finalGiaPatch, lotusCatalog.length * DIM);

  fs.writeFileSync(path.join(MERGED_CACHE, "merged_cls_f32.bin"), Buffer.from(mergedCls.buffer));
  fs.writeFileSync(path.join(MERGED_CACHE, "merged_patch_f32.bin"), Buffer.from(mergedPatch.buffer));
  fs.writeFileSync(path.join(MERGED_CACHE, "merged_catalog.json"), JSON.stringify(mergedCatalog), "utf8");

  // 以盲測冠軍配置 0.35 CLS + 0.65 MeanPatch (384D) 組合並 int8 量化匯出至 public/data/
  const W_CLS = 0.35;
  const W_PATCH = 0.65;
  const combined = new Float32Array(N * DIM);
  let maxAbs = 0;

  for (let i = 0; i < N; i++) {
    const off = i * DIM;
    let norm = 0;
    for (let d = 0; d < DIM; d++) {
      const v = mergedCls[off + d] * W_CLS + mergedPatch[off + d] * W_PATCH;
      combined[off + d] = v;
      norm += v * v;
    }
    norm = Math.sqrt(norm) || 1;
    for (let d = 0; d < DIM; d++) {
      const val = combined[off + d] / norm;
      combined[off + d] = val;
      const a = Math.abs(val);
      if (a > maxAbs) maxAbs = a;
    }
  }

  const quantScale = maxAbs / 127;
  const quantI8 = new Int8Array(N * DIM);
  for (let i = 0; i < combined.length; i++) {
    quantI8[i] = Math.max(-127, Math.min(127, Math.round(combined[i] / quantScale)));
  }

  const byCat = {};
  for (const it of mergedCatalog) {
    byCat[it.gemCategory] = (byCat[it.gemCategory] || 0) + 1;
  }

  const meta = {
    model: "Xenova/dinov2-small",
    dtype: "q8",
    count: N,
    lotusCount: lotusCatalog.length,
    giaCount: keptGia.length,
    dim: DIM,
    wCls: W_CLS,
    wPatch: W_PATCH,
    concat: false,
    quantScale,
    source: "Lotus Gemology Hyperion + GIA Gems & Gemology",
    categoryCounts: byCat,
    builtAt: new Date().toISOString(),
  };

  fs.writeFileSync(path.join(PUBLIC_DATA, "lotus-embeddings-i8.bin"), Buffer.from(quantI8.buffer));
  fs.writeFileSync(path.join(PUBLIC_DATA, "lotus-catalog.json"), JSON.stringify(mergedCatalog), "utf8");
  fs.writeFileSync(path.join(PUBLIC_DATA, "lotus-index-meta.json"), JSON.stringify(meta, null, 2), "utf8");

  console.log(`\n=== UNIFIED INDEX READY ===`);
  console.log(`Total samples: ${N} (Lotus Hyperion: ${lotusCatalog.length} + GIA G&G: ${keptGia.length})`);
  console.log(`Category breakdown:`, byCat);
  console.log(`Embeddings size: ${(quantI8.byteLength / 1024).toFixed(1)} KB`);
}

async function main() {
  const rawGia = await scrapeGiaArticles();
  const validGia = await downloadGiaThumbs(rawGia);
  await embedGiaAndMerge(validGia);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
