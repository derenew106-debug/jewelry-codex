/**
 * 步驟 1：併發下載全站 1,863 張 Lotus Hyperion 真實顯微縮圖至本機快取
 * 步驟 2：使用 Meta DINOv2-small (q8, @huggingface/transformers) 對全部 1,863 張真實顯微照抽取：
 *        - CLS 全域語義向量 (384 維, L2 正規化)
 *        - MeanPatch 局部顯微紋理向量 (384 維, L2 正規化)
 * 步驟 3：輸出乾淨結構化繁中+原文 catalog JSON 與暫存向量供盲測調優
 */
import fs from "node:fs";
import path from "node:path";
import { pipeline, env } from "@huggingface/transformers";

const ROOT = path.resolve(
  "c:/Users/user/Desktop/大千AI百寶袋/鑑定 收購品處理系統.手錶價格追蹤 採購外出系統/珠寶鑑定法典"
);
const CACHE_DIR = path.join(ROOT, "scripts/lotus-cache");
const THUMB_DIR = path.join(CACHE_DIR, "thumbs");
const RAW_CATALOG_PATH = path.join(CACHE_DIR, "lotus_raw_catalog.json");
const CLS_F32_PATH = path.join(CACHE_DIR, "lotus_cls_f32.bin");
const PATCH_F32_PATH = path.join(CACHE_DIR, "lotus_patch_f32.bin");
const CLEAN_CATALOG_PATH = path.join(CACHE_DIR, "lotus_indexed_catalog.json");

fs.mkdirSync(THUMB_DIR, { recursive: true });

function mapGemCategory(gemRaw) {
  const g = (gemRaw || "").toLowerCase();
  if (g.includes("diamond")) return "diamond";
  if (g.includes("ruby")) return "ruby";
  if (g.includes("sapphire") || g.includes("padparadscha")) return "sapphire";
  if (g.includes("emerald")) return "emerald";
  if (g.includes("spinel")) return "spinel";
  if (g.includes("jadeite") || g.includes("fei cui")) return "jadeite";
  if (g.includes("nephrite")) return "nephrite";
  if (g.includes("tourmaline") || g.includes("paraíba") || g.includes("paraiba") || g.includes("rubellite"))
    return "tourmaline";
  if (g.includes("alexandrite") || g.includes("chrysoberyl")) return "alexandrite";
  if (g.includes("garnet") || g.includes("demantoid") || g.includes("tsavorite") || g.includes("spessartine") || g.includes("grossular") || g.includes("pyrope") || g.includes("almandine"))
    return "garnet";
  if (g.includes("quartz") || g.includes("amethyst") || g.includes("citrine") || g.includes("rock crystal"))
    return "quartz";
  if (g.includes("pearl")) return "pearl";
  return "other_colored";
}

function classifyStatus(gemRaw, enhancement) {
  const g = (gemRaw || "").toLowerCase();
  const e = (enhancement || "").toLowerCase();
  if (g.includes("synthetic") || g.includes("man-made") || g.includes("assembled") || g.includes("doublet") || g.includes("triplet")) {
    return { statusTag: "synthetic", statusZh: "合成／人造／拼合" };
  }
  if (g.includes("glass hybrid") || e.includes("lead glass") || e.includes("lgh") || e.includes("h-gf") || e.includes("glass cavity") || e.includes("glass fissure")) {
    return { statusTag: "lead_glass", statusZh: "鉛玻璃／玻璃裂隙充填" };
  }
  if (e.includes("diffusion") || e.includes("h-d")) {
    return { statusTag: "diffused", statusZh: "熱擴散處理（Be/Ti 擴散）" };
  }
  if (e.includes("dyed") || g.includes("dyed") || e.includes("coating")) {
    return { statusTag: "dyed_coated", statusZh: "染色／覆膜處理" };
  }
  if (e.includes("fissure filling") || e.includes("ff-o")) {
    return { statusTag: "oil_resin", statusZh: "裂隙注油／注膠充填" };
  }
  if (e.includes("heat + fissure healing") || e.includes("h-fh")) {
    return { statusTag: "heated_flux", statusZh: "高溫助熔劑癒合加熱" };
  }
  if (e.includes("heat") || e.includes("(h)")) {
    return { statusTag: "heated", statusZh: "熱處理（有燒）" };
  }
  if (e.includes("irradiation")) {
    return { statusTag: "irradiated", statusZh: "輻照處理" };
  }
  if (e.includes("none detected") || e.includes("no indications of heating")) {
    return { statusTag: "natural_unheated", statusZh: "天然無處理（無燒）" };
  }
  return { statusTag: "unspecified", statusZh: "天然（處理未載明）" };
}

function translateOriginZh(origin) {
  const o = origin || "";
  if (!o || o === "Unspecified" || o === "No Origin" || o === "Not Determinable") return "產地未定／通用";
  const map = [
    [/Mogok/i, "緬甸抹谷（Mogok）"],
    [/Mong Hsu/i, "緬甸孟蘇（Mong Hsu）"],
    [/Myanmar|Burma/i, "緬甸（Myanmar）"],
    [/Mozambique/i, "莫三比克（Mozambique）"],
    [/Kashmir/i, "喀什米爾（Kashmir）"],
    [/Sri Lanka|Ceylon/i, "斯里蘭卡（Ceylon）"],
    [/Madagascar/i, "馬達加斯加（Madagascar）"],
    [/Colombia/i, "哥倫比亞（Colombia）"],
    [/Zambia/i, "尚比亞（Zambia）"],
    [/Brazil/i, "巴西（Brazil）"],
    [/Mahenge/i, "坦尚尼亞馬亨蓋（Mahenge）"],
    [/Tanzania/i, "坦尚尼亞（Tanzania）"],
    [/Vietnam/i, "越南（Vietnam）"],
    [/Thailand|Cambodia/i, "泰國／柬埔寨"],
    [/Australia/i, "澳洲（Australia）"],
    [/Afghanistan/i, "阿富汗（Afghanistan）"],
    [/Pakistan/i, "巴基斯坦（Pakistan）"],
    [/Tajikistan/i, "塔吉克（Tajikistan）"],
    [/Nigeria/i, "奈及利亞（Nigeria）"],
    [/Ethiopia/i, "衣索比亞（Ethiopia）"],
    [/Russia/i, "俄羅斯（Russia）"],
    [/Montana|USA/i, "美國蒙大拿（Montana）"],
    [/East Africa/i, "東非（East Africa）"],
    [/Kenya/i, "肯亞（Kenya）"],
    [/Greenland/i, "格陵蘭（Greenland）"],
    [/China/i, "中國（China）"],
  ];
  for (const [re, zh] of map) {
    if (re.test(o)) return zh;
  }
  return o;
}

function translateGemZh(gemRaw) {
  const g = gemRaw || "";
  const map = [
    [/Synthetic Star Ruby/i, "合成星光紅寶石"],
    [/Synthetic Ruby/i, "合成紅寶石"],
    [/Glass Hybrid.*Ruby/i, "鉛玻璃充填紅寶石"],
    [/Star Ruby/i, "星光紅寶石"],
    [/Trapiche Ruby/i, "達碧茲紅寶石"],
    [/Ruby/i, "紅寶石"],
    [/Synthetic.*Sapphire/i, "合成藍寶石"],
    [/Padparadscha/i, "帕帕拉夏剛玉"],
    [/Color-Change Sapphire/i, "變色藍寶石"],
    [/Star Sapphire/i, "星光藍寶石"],
    [/Trapiche Sapphire/i, "達碧茲藍寶石"],
    [/Sapphire/i, "藍寶石"],
    [/Synthetic Spinel/i, "合成尖晶石"],
    [/Spinel/i, "尖晶石"],
    [/Trapiche Emerald/i, "達碧茲祖母綠"],
    [/Emerald/i, "祖母綠"],
    [/Aquamarine/i, "海藍寶"],
    [/Morganite/i, "摩根石"],
    [/Beryl/i, "綠柱石"],
    [/Diamond/i, "鑽石"],
    [/Fei Cui|Jadeite/i, "翡翠"],
    [/Nephrite/i, "和田玉"],
    [/Demantoid/i, "翠榴石（石榴石）"],
    [/Tsavorite/i, "沙弗萊（石榴石）"],
    [/Spessartine/i, "芬達石（錳鋁榴石）"],
    [/Garnet/i, "石榴石"],
    [/Paraíba|Paraiba/i, "帕拉伊巴碧璽"],
    [/Tourmaline|Rubellite/i, "碧璽"],
    [/Alexandrite/i, "亞歷山大變色石"],
    [/Chrysoberyl/i, "金綠寶石"],
    [/Tanzanite|Zoisite/i, "丹泉石（坦桑石）"],
    [/Peridot/i, "橄欖石"],
    [/Topaz/i, "拓帕石"],
    [/Zircon/i, "鋯石"],
    [/Amethyst/i, "紫水晶"],
    [/Rock Crystal|Quartz/i, "水晶／石英"],
    [/Opal/i, "蛋白石"],
    [/Man-Made Glass/i, "人造玻璃仿品"],
  ];
  for (const [re, zh] of map) {
    if (re.test(g)) return zh;
  }
  return g;
}

function l2Normalize(vec) {
  let norm = 0;
  for (let i = 0; i < vec.length; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm) || 1;
  const out = new Float32Array(vec.length);
  for (let i = 0; i < vec.length; i++) out[i] = vec[i] / norm;
  return out;
}

async function downloadThumbs(rawList) {
  let idx = 0;
  let downloaded = 0;
  let skipped = 0;
  let failed = 0;

  async function worker() {
    while (idx < rawList.length) {
      const item = rawList[idx++];
      const filePath = path.join(THUMB_DIR, `${item.id}.jpg`);
      if (fs.existsSync(filePath) && fs.statSync(filePath).size > 2000) {
        skipped++;
        continue;
      }
      let ok = false;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const res = await fetch(item.thumbUrl, {
            headers: { "User-Agent": "Mozilla/5.0" },
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.length < 1500) throw new Error("Too small");
          fs.writeFileSync(filePath, buf);
          downloaded++;
          ok = true;
          break;
        } catch {
          await new Promise((r) => setTimeout(r, 500 * attempt));
        }
      }
      if (!ok) failed++;
      const totalDone = downloaded + skipped + failed;
      if (totalDone % 200 === 0 || totalDone === rawList.length) {
        console.log(`[Download] ${totalDone}/${rawList.length} (new:${downloaded}, cached:${skipped}, fail:${failed})`);
      }
    }
  }

  await Promise.all(Array.from({ length: 12 }, () => worker()));
  console.log(`Download finished: new=${downloaded}, cached=${skipped}, fail=${failed}`);
}

async function main() {
  const rawList = JSON.parse(fs.readFileSync(RAW_CATALOG_PATH, "utf8"));
  console.log(`Loaded raw catalog: ${rawList.length} samples`);

  await downloadThumbs(rawList);

  // 篩出成功下載之有效樣本
  const validItems = rawList.filter((item) => {
    const fp = path.join(THUMB_DIR, `${item.id}.jpg`);
    return fs.existsSync(fp) && fs.statSync(fp).size > 2000;
  });
  console.log(`Valid cached thumbnails: ${validItems.length}`);

  env.allowLocalModels = false;
  console.log("Loading Meta Xenova/dinov2-small (q8)...");
  const extractor = await pipeline("image-feature-extraction", "Xenova/dinov2-small", {
    dtype: "q8",
  });

  const DIM = 384;
  const clsBuf = new Float32Array(validItems.length * DIM);
  const patchBuf = new Float32Array(validItems.length * DIM);
  const cleanCatalog = [];

  const t0 = Date.now();
  for (let i = 0; i < validItems.length; i++) {
    const item = validItems[i];
    const fp = path.join(THUMB_DIR, `${item.id}.jpg`);
    const out = await extractor(fp);
    // out.dims = [1, 257, 384]; token 0 = CLS, tokens 1..256 = patch tokens
    const data = out.data;
    const nTokens = out.dims[1]; // 257
    const clsRaw = new Float32Array(DIM);
    for (let d = 0; d < DIM; d++) clsRaw[d] = data[d];
    const clsNorm = l2Normalize(clsRaw);

    const patchRaw = new Float32Array(DIM);
    const patchCount = Math.max(1, nTokens - 1);
    for (let t = 1; t < nTokens; t++) {
      const off = t * DIM;
      for (let d = 0; d < DIM; d++) {
        patchRaw[d] += data[off + d];
      }
    }
    for (let d = 0; d < DIM; d++) patchRaw[d] /= patchCount;
    const patchNorm = l2Normalize(patchRaw);

    clsBuf.set(clsNorm, i * DIM);
    patchBuf.set(patchNorm, i * DIM);

    const { statusTag, statusZh } = classifyStatus(item.gemRaw, item.enhancement);
    cleanCatalog.push({
      id: item.id,
      pageUrl: item.pageUrl,
      thumbUrl: item.thumbUrl,
      fullUrl: item.fullUrl,
      gemCategory: mapGemCategory(item.gemRaw),
      gemRaw: item.gemRaw,
      gemZh: translateGemZh(item.gemRaw),
      origin: item.origin,
      originZh: translateOriginZh(item.origin),
      enhancement: item.enhancement,
      statusTag,
      statusZh,
      lighting: item.lighting,
      fov: item.fov,
      photographer: item.photographer,
      description: item.description,
      reference: item.reference,
    });

    if ((i + 1) % 100 === 0 || i + 1 === validItems.length) {
      const elapsedSec = (Date.now() - t0) / 1000;
      const rate = (i + 1) / elapsedSec;
      const eta = Math.round((validItems.length - (i + 1)) / rate);
      console.log(
        `[Embed] ${i + 1}/${validItems.length} (${((i + 1) / validItems.length * 100).toFixed(1)}%) | ${rate.toFixed(1)} img/s | ETA ${eta}s`
      );
    }
  }

  fs.writeFileSync(CLS_F32_PATH, Buffer.from(clsBuf.buffer));
  fs.writeFileSync(PATCH_F32_PATH, Buffer.from(patchBuf.buffer));
  fs.writeFileSync(CLEAN_CATALOG_PATH, JSON.stringify(cleanCatalog), "utf8");
  console.log(`ALL DONE! Indexed ${cleanCatalog.length} real Lotus Hyperion photomicrographs in ${Math.round((Date.now() - t0) / 1000)}s`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
