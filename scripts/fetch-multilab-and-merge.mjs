/**
 * 多權威實驗室真實顯微照匯入與 DINOv2-small 向量合併腳本
 * 來源：
 *   1. 既有已快取之 Lotus Gemology Hyperion（1,863 張真實實拍，直接複用快取向量）
 *   2. AIGS Inclusion Gallery（全部 8 大館藏：Ruby / Sapphire / Emerald / Diamond / Spinel / Peridot / Other Gems / Synthetic Gems，共 ~484 張）
 *   3. SSEF Research（翡翠 B/C 貨、祖母綠充填與產地、鑽石天然與 CVD/HPHT 專文顯微實拍）
 *   4. Gem-A Gem Hub（鑽石／祖母綠／翡翠包裹體顯微實拍）
 *
 * 輸出至 public/data/：
 *   - lotus-catalog.json（統一多實驗室目錄，保留每筆 sourceLab 與原頁永久連結）
 *   - lotus-embeddings-i8.bin（384D 0.35 CLS + 0.65 MeanPatch int8 量化向量）
 *   - lotus-index-meta.json（含各實驗室與各寶石統計）
 */
import fs from "node:fs";
import path from "node:path";
import { pipeline, env } from "@huggingface/transformers";

const ROOT = path.resolve(
  "c:/Users/user/Desktop/大千AI百寶袋/鑑定 收購品處理系統.手錶價格追蹤 採購外出系統/珠寶鑑定法典"
);
const LOTUS_CACHE = path.join(ROOT, "scripts/lotus-cache");
const MULTI_CACHE = path.join(ROOT, "scripts/multilab-cache");
const MULTI_THUMBS = path.join(MULTI_CACHE, "thumbs");
const MERGED_CACHE = path.join(ROOT, "scripts/merged-cache");
const PUBLIC_DATA = path.join(ROOT, "public/data");

fs.mkdirSync(MULTI_THUMBS, { recursive: true });
fs.mkdirSync(MERGED_CACHE, { recursive: true });
fs.mkdirSync(PUBLIC_DATA, { recursive: true });

function decodeEntities(s) {
  return (s || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#8217;|&#8216;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&mdash;|&#8212;/g, "—")
    .replace(/&ndash;|&#8211;/g, "–")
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

function mapGemFromText(text, fallbackCat = "other_colored") {
  const s = (text || "").toLowerCase();
  if (/\bdiamond\b/.test(s)) {
    if (/\bsynthetic|cvd|hpht[- ]grown|lab[- ]grown\b/.test(s)) return { gemCategory: "diamond", gemZh: "合成鑽石", gemRaw: "Synthetic Diamond" };
    return { gemCategory: "diamond", gemZh: "鑽石", gemRaw: "Diamond" };
  }
  if (/\bemerald\b/.test(s)) {
    if (/\bsynthetic|hydrothermal|flux\b/.test(s)) return { gemCategory: "emerald", gemZh: "合成祖母綠", gemRaw: "Synthetic Emerald" };
    if (/\btrapiche\b/.test(s)) return { gemCategory: "emerald", gemZh: "達碧茲祖母綠", gemRaw: "Trapiche Emerald" };
    return { gemCategory: "emerald", gemZh: "祖母綠", gemRaw: "Emerald" };
  }
  if (/\bruby\b/.test(s)) {
    if (/\bsynthetic|flame[- ]?fusion|verneuil|flux|hydrothermal|czochralski\b/.test(s)) return { gemCategory: "ruby", gemZh: "合成紅寶石", gemRaw: "Synthetic Ruby" };
    if (/\blead[- ]?glass|glass[- ]?fill\b/.test(s)) return { gemCategory: "ruby", gemZh: "鉛玻璃充填紅寶石", gemRaw: "Glass-Filled Ruby" };
    return { gemCategory: "ruby", gemZh: "紅寶石", gemRaw: "Ruby" };
  }
  if (/\bsapphire|padparadscha\b/.test(s)) {
    if (/\bsynthetic|flame[- ]?fusion|verneuil|flux|hydrothermal|czochralski\b/.test(s)) return { gemCategory: "sapphire", gemZh: "合成藍寶石", gemRaw: "Synthetic Sapphire" };
    if (/\bpadparadscha\b/.test(s)) return { gemCategory: "sapphire", gemZh: "帕帕拉夏剛玉", gemRaw: "Padparadscha Sapphire" };
    return { gemCategory: "sapphire", gemZh: "藍寶石", gemRaw: "Sapphire" };
  }
  if (/\bspinel\b/.test(s)) {
    if (/\bsynthetic|flame[- ]?fusion|flux\b/.test(s)) return { gemCategory: "spinel", gemZh: "合成尖晶石", gemRaw: "Synthetic Spinel" };
    return { gemCategory: "spinel", gemZh: "尖晶石", gemRaw: "Spinel" };
  }
  if (/\bjadeite|fei[- ]?cui|omphacite|kosmochlor\b/.test(s)) {
    return { gemCategory: "jadeite", gemZh: "翡翠", gemRaw: "Jadeite / Fei Cui" };
  }
  if (/\bnephrite\b/.test(s)) {
    return { gemCategory: "nephrite", gemZh: "和田玉／軟玉", gemRaw: "Nephrite" };
  }
  if (/\bpara[ií]ba|tourmaline|elbaite|rubellite\b/.test(s)) {
    return { gemCategory: "tourmaline", gemZh: /\bpara[ií]ba\b/.test(s) ? "帕拉伊巴碧璽" : "碧璽", gemRaw: "Tourmaline" };
  }
  if (/\balexandrite|chrysoberyl\b/.test(s)) {
    return { gemCategory: "alexandrite", gemZh: /\balexandrite\b/.test(s) ? "亞歷山大變色石" : "金綠寶石", gemRaw: "Chrysoberyl / Alexandrite" };
  }
  if (/\bgarnet|demantoid|tsavorite|spessartine|grossular|almandine|pyrope|rhodolite|hessonite\b/.test(s)) {
    const zh = /\bdemantoid\b/.test(s) ? "翠榴石（石榴石）" : /\btsavorite\b/.test(s) ? "沙弗萊（石榴石）" : "石榴石";
    return { gemCategory: "garnet", gemZh: zh, gemRaw: "Garnet" };
  }
  if (/\bquartz|amethyst|citrine|rock crystal|chalcedony|agate\b/.test(s)) {
    return { gemCategory: "quartz", gemZh: /\bamethyst\b/.test(s) ? "紫水晶" : "水晶／石英", gemRaw: "Quartz" };
  }
  if (/\bpearl\b/.test(s)) {
    return { gemCategory: "pearl", gemZh: "珍珠", gemRaw: "Pearl" };
  }
  if (/\bperidot|olivine\b/.test(s)) return { gemCategory: "other_colored", gemZh: "橄欖石", gemRaw: "Peridot" };
  if (/\btopaz\b/.test(s)) return { gemCategory: "other_colored", gemZh: "拓帕石", gemRaw: "Topaz" };
  if (/\bzircon\b/.test(s)) return { gemCategory: "other_colored", gemZh: "鋯石", gemRaw: "Zircon" };
  if (/\btanzanite|zoisite\b/.test(s)) return { gemCategory: "other_colored", gemZh: "丹泉石", gemRaw: "Tanzanite / Zoisite" };
  if (/\baquamarine|morganite|beryl\b/.test(s)) return { gemCategory: "other_colored", gemZh: "海藍寶／綠柱石", gemRaw: "Beryl" };
  if (/\bopal\b/.test(s)) return { gemCategory: "other_colored", gemZh: "歐泊／蛋白石", gemRaw: "Opal" };
  if (/\bmoonstone|sunstone|feldspar|labradorite\b/.test(s)) return { gemCategory: "other_colored", gemZh: "長石／月光石", gemRaw: "Feldspar" };
  if (/\bglass\b/.test(s) && !/lead[- ]?glass|glass[- ]?fill/.test(s)) {
    return { gemCategory: "other_colored", gemZh: "玻璃仿品", gemRaw: "Man-Made Glass" };
  }

  const fbMap = {
    ruby: { gemCategory: "ruby", gemZh: "紅寶石", gemRaw: "Ruby" },
    sapphire: { gemCategory: "sapphire", gemZh: "藍寶石", gemRaw: "Sapphire" },
    emerald: { gemCategory: "emerald", gemZh: "祖母綠", gemRaw: "Emerald" },
    diamond: { gemCategory: "diamond", gemZh: "鑽石", gemRaw: "Diamond" },
    spinel: { gemCategory: "spinel", gemZh: "尖晶石", gemRaw: "Spinel" },
    jadeite: { gemCategory: "jadeite", gemZh: "翡翠", gemRaw: "Jadeite" },
    other_colored: { gemCategory: "other_colored", gemZh: "彩色寶石", gemRaw: "Gemstone" },
  };
  return fbMap[fallbackCat] || fbMap.other_colored;
}

function classifyStatusFromText(text, forceSynthetic = false) {
  const s = (text || "").toLowerCase();
  if (
    forceSynthetic ||
    /\b(synthetic|flame[- ]?fusion|verneuil|flux[- ]?grown|hydrothermal|czochralski|pulling|cvd|hpht[- ]grown|lab[- ]?grown|laboratory[- ]?grown|assembled|doublet|triplet|man[- ]?made|imitation|simulant|chatham|gilson|kashan|ramaura|biron|tairus|knischka)\b/i.test(
      s
    )
  ) {
    let enh = "Synthetic / Man-Made";
    if (/flame[- ]?fusion|verneuil/i.test(s)) enh = "Flame-Fusion Synthetic";
    else if (/flux/i.test(s)) enh = "Flux-Grown Synthetic";
    else if (/hydrothermal/i.test(s)) enh = "Hydrothermal Synthetic";
    else if (/cvd/i.test(s)) enh = "CVD Synthetic";
    else if (/hpht/i.test(s)) enh = "HPHT Synthetic";
    else if (/doublet|triplet|assembled/i.test(s)) enh = "Assembled (Doublet/Triplet)";
    return { statusTag: "synthetic", statusZh: "合成／人造／拼合", enhancement: enh };
  }
  if (/\b(lead[- ]?glass|glass[- ]?fill|glass[- ]?cavity|cobalt[- ]?glass|yehuda)\b/i.test(s)) {
    return { statusTag: "lead_glass", statusZh: "鉛玻璃／玻璃裂隙充填", enhancement: "Glass-Filled" };
  }
  if (/\b(beryllium|be[- ]?diffus|titanium[- ]?diffus|surface[- ]?diffus|lattice[- ]?diffus|diffused)\b/i.test(s)) {
    return { statusTag: "diffused", statusZh: "熱擴散處理（Be/Ti 擴散）", enhancement: "Diffusion Treated" };
  }
  if (/\b(dyed|dye\b|c[- ]?jade|b\+c|coating|coated|quench[- ]?crackl)/i.test(s)) {
    return { statusTag: "dyed_coated", statusZh: "染色／覆膜處理", enhancement: "Dyed / Coated" };
  }
  if (
    /\b(filled with oil|oil[- ]?fill|oiled|opticon|epoxy|resin|polymer|impregnat|b[- ]?jade|clarity[- ]?enhanc|fissure[- ]?fill|fracture[- ]?fill|cedarwood)\b/i.test(
      s
    ) &&
    !/\b(no oil|unoiled|unfilled|untreated|no clarity|without oil)\b/i.test(s)
  ) {
    return { statusTag: "oil_resin", statusZh: "裂隙注油／注膠充填", enhancement: "Fissure-Filled (Oil/Resin)" };
  }
  if (/\b(flux[- ]?heal|fissure[- ]?heal|heat.*flux|borax)\b/i.test(s)) {
    return { statusTag: "heated_flux", statusZh: "高溫助熔劑癒合加熱", enhancement: "Heated + Flux Healing" };
  }
  if (/\b(heated|heat[- ]?treat|thermal|burnt|melted|discoid|tension halo|snowball|hpht[- ]treat|laser[- ]drill)\b/i.test(s) && !/\bunheated|no heat|not heated\b/i.test(s)) {
    return { statusTag: "heated", statusZh: "熱處理（有燒／加熱痕）", enhancement: "Heated / Thermal Treated" };
  }
  if (/\b(irradiat|radiation)\b/i.test(s)) {
    return { statusTag: "irradiated", statusZh: "輻照處理", enhancement: "Irradiated" };
  }
  if (/\b(unheated|no heat|natural|untreated|no oil|a[- ]?jade|#natural)\b/i.test(s)) {
    return { statusTag: "natural_unheated", statusZh: "天然無處理（無燒／原礦）", enhancement: "Natural / Unheated" };
  }
  return { statusTag: "natural_unheated", statusZh: "天然（原礦包裹體特徵）", enhancement: "Natural (Unspecified Treatment)" };
}

function detectOriginFromText(text) {
  const s = text || "";
  const map = [
    [/Mogok/i, "Myanmar (Mogok)", "緬甸抹谷（Mogok）"],
    [/Mong Hsu/i, "Myanmar (Mong Hsu)", "緬甸孟蘇（Mong Hsu）"],
    [/Myanmar|Burma/i, "Myanmar", "緬甸（Myanmar）"],
    [/Mozambique/i, "Mozambique", "莫三比克（Mozambique）"],
    [/Kashmir/i, "Kashmir", "喀什米爾（Kashmir）"],
    [/Sri Lanka|Ceylon/i, "Sri Lanka", "斯里蘭卡（Ceylon）"],
    [/Madagascar/i, "Madagascar", "馬達加斯加（Madagascar）"],
    [/Muzo/i, "Colombia (Muzo)", "哥倫比亞木佐（Muzo）"],
    [/Chivor/i, "Colombia (Chivor)", "哥倫比亞契沃爾（Chivor）"],
    [/Colombia/i, "Colombia", "哥倫比亞（Colombia）"],
    [/Zambia|Kafubu|Kagem|Musakashi/i, "Zambia", "尚比亞（Zambia）"],
    [/Brazil/i, "Brazil", "巴西（Brazil）"],
    [/Panjshir|Afghanistan/i, "Afghanistan", "阿富汗（Afghanistan）"],
    [/Swat|Pakistan/i, "Pakistan", "巴基斯坦（Pakistan）"],
    [/Ethiopia/i, "Ethiopia", "衣索比亞（Ethiopia）"],
    [/Zimbabwe|Sandawana/i, "Zimbabwe (Sandawana)", "辛巴威（Sandawana）"],
    [/Russia|Ural/i, "Russia", "俄羅斯（Russia）"],
    [/Thailand|Chanthaburi|Kanchanaburi|Cambodia|Pailin/i, "Thailand / Cambodia", "泰國／柬埔寨"],
    [/Vietnam|Luc Yen/i, "Vietnam", "越南（Vietnam）"],
    [/Tanzania|Mahenge|Winza/i, "Tanzania", "坦尚尼亞（Tanzania）"],
    [/Australia|Riverina/i, "Australia", "澳洲（Australia）"],
    [/Nigeria/i, "Nigeria", "奈及利亞（Nigeria）"],
    [/Tajikistan/i, "Tajikistan", "塔吉克（Tajikistan）"],
    [/Montana|USA|Arizona/i, "USA", "美國（USA）"],
    [/Kenya/i, "Kenya", "肯亞（Kenya）"],
    [/Guatemala/i, "Guatemala", "瓜地馬拉（Guatemala）"],
    [/Kazakhstan/i, "Kazakhstan", "哈薩克（Kazakhstan）"],
    [/China|Xinjiang/i, "China", "中國（China）"],
  ];
  for (const [re, en, zh] of map) {
    if (re.test(s)) return { origin: en, originZh: zh };
  }
  return { origin: "Unspecified", originZh: "產地未定／通用" };
}

// =========================================================================
// 1. 抓取 AIGS 全 8 大包裹體館藏（~484 張真實實驗室顯微照！）
// =========================================================================
async function fetchAigsAll() {
  const categories = [
    { catid: 1, title: "Inclusions in Ruby", fallbackCat: "ruby", syn: false },
    { catid: 2, title: "Inclusions in Sapphire", fallbackCat: "sapphire", syn: false },
    { catid: 3, title: "Inclusions in Emerald", fallbackCat: "emerald", syn: false },
    { catid: 4, title: "Inclusions in Diamond", fallbackCat: "diamond", syn: false },
    { catid: 5, title: "Inclusions in Spinel", fallbackCat: "spinel", syn: false },
    { catid: 6, title: "Inclusions in Peridot", fallbackCat: "other_colored", syn: false },
    { catid: 7, title: "Inclusions in Other Gems and Minerals", fallbackCat: "other_colored", syn: false },
    { catid: 8, title: "Inclusions in Synthetic Gems", fallbackCat: "other_colored", syn: true },
  ];

  const items = [];
  const seenUrl = new Set();

  for (const cat of categories) {
    const pageUrl = `https://www.aigsthailand.com/viewgallery.aspx?catid=${cat.catid}&title=${encodeURIComponent(cat.title)}&Ins=1`;
    let catCount = 0;

    for (let page = 1; page <= 12; page++) {
      const res = await fetch("https://www.aigsthailand.com/viewgallery.aspx/DisplayInclusionNew", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8", "User-Agent": "Mozilla/5.0" },
        body: JSON.stringify({ pageNumber: String(page), catid: String(cat.catid), title: cat.title, ins: "1" }),
      });
      if (!res.ok) break;
      const j = await res.json();
      const html = j.d || "";
      const blocks = html.split(/<div class='col-lg-3/i).slice(1);
      if (blocks.length === 0) break;

      for (const blk of blocks) {
        const hrefM = blk.match(/href=['"]([^'"]+)['"]/i);
        const titleM = blk.match(/title=['"]([^'"]*)['"]/i);
        if (!hrefM) continue;
        const imgUrl = hrefM[1].replace(/aigsschool\/\/Inclusion/i, "aigsschool/Inclusion").replace(/\\/g, "/");
        if (seenUrl.has(imgUrl)) continue;
        seenUrl.add(imgUrl);

        const captionRaw = decodeEntities(titleM ? titleM[1] : cat.title);
        // 清理尾巴過長 hashtag 以便閱讀，但保留全文供分類與搜尋
        const cleanDesc = captionRaw.replace(/\s+#[A-Za-z0-9_]+/g, "").trim() || captionRaw;
        const gemInfo = mapGemFromText(`${cat.title} ${captionRaw}`, cat.fallbackCat);
        const statusInfo = classifyStatusFromText(captionRaw, cat.syn);
        const origInfo = cat.syn
          ? { origin: "Laboratory-Grown", originZh: "實驗室合成（無自然產地）" }
          : detectOriginFromText(captionRaw);

        catCount++;
        items.push({
          sourceLab: "AIGS",
          pageUrl,
          thumbUrl: imgUrl,
          fullUrl: imgUrl,
          gemCategory: gemInfo.gemCategory,
          gemRaw: `${gemInfo.gemRaw} (AIGS)`,
          gemZh: gemInfo.gemZh,
          origin: origInfo.origin,
          originZh: origInfo.originZh,
          enhancement: statusInfo.enhancement,
          statusTag: statusInfo.statusTag,
          statusZh: statusInfo.statusZh,
          lighting: /darkfield/i.test(captionRaw) ? "Darkfield" : /polar/i.test(captionRaw) ? "Crossed Polars" : "Microscope",
          fov: "",
          photographer: "AIGS Laboratory (Bangkok)",
          description: cleanDesc,
          reference: `AIGS Inclusion Gallery — ${cat.title}`,
        });
      }
      if (blocks.length < 40) break;
    }
    console.log(`[AIGS] catid=${cat.catid} (${cat.title}): ${catCount} items`);
  }

  return items;
}

// =========================================================================
// 2. 抓取 SSEF Research（翡翠／祖母綠／鑽石 專文顯微實拍）
// =========================================================================
async function fetchSsefCurated() {
  console.log("\nFetching SSEF post-sitemap.xml...");
  const xml = await (await fetch("https://www.ssef.ch/post-sitemap.xml", { headers: { "User-Agent": "Mozilla/5.0" } })).text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

  const targets = [];
  const seenU = new Set();
  const add = (u, hint) => {
    if (seenU.has(u)) return;
    seenU.add(u);
    targets.push({ url: u, hint });
  };

  for (const u of locs) {
    if (/jade|jadeite|omphacite|kosmochlor/i.test(u) && !/einige-gedanken/i.test(u)) add(u, "jadeite");
  }
  for (const u of locs) {
    if (/emerald/i.test(u) && !/scholarship|auction|podcast|award|recheck/i.test(u)) add(u, "emerald");
  }
  for (const u of locs) {
    if (/diamond/i.test(u) && /inclusion|synthetic|cvd|hpht|treat|asteri|window|fraud|trapiche|green|pink|type|clarity|salted/i.test(u)) {
      add(u, "diamond");
    }
  }

  console.log(`[SSEF] Target articles: ${targets.length}`);
  const items = [];
  const seenImg = new Set();

  let cursor = 0;
  async function worker() {
    while (cursor < targets.length) {
      const { url, hint } = targets[cursor++];
      try {
        const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
        if (!res.ok) continue;
        const html = await res.text();
        const rawTitle = (html.match(/<title>([^<]+)<\/title>/i) || [])[1] || "";
        const title = decodeEntities(rawTitle.replace(/\s*[-–|]\s*SSEF.*$/i, ""));

        const figs = [...html.matchAll(/<figure[\s\S]*?<\/figure>/gi)].map((m) => m[0]);
        let perArt = 0;
        for (const f of figs) {
          if (perArt >= 4) break;
          const capM = f.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i);
          const srcM = f.match(/<img[^>]+src=["']([^"']+)["']/i);
          if (!srcM) continue;
          const imgUrl = srcM[1].startsWith("http") ? srcM[1] : `https://www.ssef.ch${srcM[1]}`;
          if (seenImg.has(imgUrl)) continue;
          if (/logo|favicon|facette-\d|scholarship|portrait|press-and-web|hong-kong|award|team/i.test(imgUrl)) continue;
          const caption = decodeEntities((capM ? capM[1] : "").replace(/<[^>]+>/g, " "));
          if (!caption || caption.length < 20) continue;

          // 嚴格只取顯微／包裹體／染色裂隙／螢光成像，排除光譜圖、地圖、人員、表格
          const reject = /\b(spectrum|spectra|ftir|raman|uv-vis|edxrf|plot|graph|chart|diagram|map|table|dr\.|professor|author|course|conference|building|instrument|spectrometer|laboratory)\b/i;
          if (reject.test(caption)) continue;
          const accept = /\b(microscop|photomicrograph|inclusion|fissure|fracture|filling|resin|oil|dyed|dye|impregnat|cvd|hpht|synthetic|fluorescence|diamondview|crystal|three-phase|two-phase|cloud|graining|needle|silk|growth|zoning|asteri|trapiche|jadeite|omphacite|magnif|fov|field of view)\b/i;
          if (!accept.test(caption)) continue;

          seenImg.add(imgUrl);
          perArt++;
          const gemInfo = mapGemFromText(`${title} ${caption}`, hint);
          const statusInfo = classifyStatusFromText(`${title} ${caption}`, false);
          const origInfo = statusInfo.statusTag === "synthetic"
            ? { origin: "Laboratory-Grown", originZh: "實驗室合成（無自然產地）" }
            : detectOriginFromText(`${title} ${caption}`);

          items.push({
            sourceLab: "SSEF",
            pageUrl: url,
            thumbUrl: imgUrl,
            fullUrl: imgUrl,
            gemCategory: gemInfo.gemCategory,
            gemRaw: `${gemInfo.gemRaw} (SSEF)`,
            gemZh: gemInfo.gemZh,
            origin: origInfo.origin,
            originZh: origInfo.originZh,
            enhancement: statusInfo.enhancement,
            statusTag: statusInfo.statusTag,
            statusZh: statusInfo.statusZh,
            lighting: /fluorescence|uv/i.test(caption) ? "UV Fluorescence" : "Microscope",
            fov: "",
            photographer: "SSEF Swiss Gemmological Institute",
            description: `${title} — ${caption}`,
            reference: `SSEF Research: ${title}`,
          });
        }
      } catch {
        // skip
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, () => worker()));
  console.log(`[SSEF] Extracted ${items.length} curated photomicrographs`);
  return items;
}

// =========================================================================
// 3. 抓取 Gem-A Gem Hub（鑽石／祖母綠／翡翠包裹體顯微圖）
// =========================================================================
async function fetchGemaCurated() {
  console.log("\nFetching Gem-A post-sitemap.xml...");
  const xml = await (await fetch("https://gem-a.com/post-sitemap.xml", { headers: { "User-Agent": "Mozilla/5.0" } })).text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const targets = locs.filter(
    (u) =>
      /inclusion|synthetic|diamond|emerald|jade/i.test(u) &&
      !/coronet|crown|queen|auction|shapes|cuts|award|conference|graduation|podcast/i.test(u)
  );
  console.log(`[Gem-A] Target articles: ${targets.length}`);

  const items = [];
  const seenImg = new Set();
  for (const url of targets.slice(0, 35)) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
      if (!res.ok) continue;
      const html = await res.text();
      const rawTitle = (html.match(/<title>([^<]+)<\/title>/i) || [])[1] || "";
      const title = decodeEntities(rawTitle.replace(/\s*[-–|]\s*Gem-A.*$/i, ""));

      const figs = [...html.matchAll(/<figure[\s\S]*?<\/figure>/gi)].map((m) => m[0]);
      let perArt = 0;
      for (const f of figs) {
        if (perArt >= 4) break;
        const srcM = f.match(/<img[^>]+src=["']([^"']+)["']/i);
        const capM = f.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i);
        if (!srcM) continue;
        const imgUrl = srcM[1].startsWith("http") ? srcM[1] : `https://gem-a.com${srcM[1]}`;
        if (seenImg.has(imgUrl)) continue;
        if (/logo|crest|icon|banner|portrait|author/i.test(imgUrl)) continue;
        const caption = decodeEntities((capM ? capM[1] : "").replace(/<[^>]+>/g, " "));
        if (!caption || caption.length < 18) continue;
        if (/\b(spectrum|plot|graph|chart|diagram|map|author|tutor|student|book)\b/i.test(caption)) continue;
        if (!/\b(inclusion|photomicrograph|microscop|crystal|feather|cloud|needle|fissure|fracture|fluorescence|synthetic|cvd|hpht|three-phase|jadeite|emerald|diamond|magnif)\b/i.test(caption)) {
          continue;
        }
        seenImg.add(imgUrl);
        perArt++;
        const hint = /jade/i.test(url) ? "jadeite" : /emerald/i.test(url) ? "emerald" : /diamond/i.test(url) ? "diamond" : "other_colored";
        const gemInfo = mapGemFromText(`${title} ${caption}`, hint);
        const statusInfo = classifyStatusFromText(`${title} ${caption}`, false);
        const origInfo = detectOriginFromText(`${title} ${caption}`);
        items.push({
          sourceLab: "Gem-A",
          pageUrl: url,
          thumbUrl: imgUrl,
          fullUrl: imgUrl,
          gemCategory: gemInfo.gemCategory,
          gemRaw: `${gemInfo.gemRaw} (Gem-A)`,
          gemZh: gemInfo.gemZh,
          origin: origInfo.origin,
          originZh: origInfo.originZh,
          enhancement: statusInfo.enhancement,
          statusTag: statusInfo.statusTag,
          statusZh: statusInfo.statusZh,
          lighting: /fluorescence/i.test(caption) ? "UV Fluorescence" : "Microscope",
          fov: "",
          photographer: "Gem-A (Gemmological Association of Great Britain)",
          description: `${title} — ${caption}`,
          reference: `Gem-A Gem Hub: ${title}`,
        });
      }
    } catch {
      // skip
    }
  }
  console.log(`[Gem-A] Extracted ${items.length} curated photomicrographs`);
  return items;
}

async function downloadThumbs(items) {
  let idx = 0;
  let downloaded = 0;
  let cached = 0;
  let failed = 0;

  async function worker() {
    while (idx < items.length) {
      const item = items[idx++];
      const ext = item.thumbUrl.toLowerCase().includes(".png") ? "png" : item.thumbUrl.toLowerCase().includes(".webp") ? "webp" : "jpg";
      const fp = path.join(MULTI_THUMBS, `${item.id}.${ext}`);
      item._localPath = fp;

      if (fs.existsSync(fp) && fs.statSync(fp).size > 2500) {
        cached++;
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
          if (buf.length < 2500) throw new Error("Too small");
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
      if (done % 100 === 0 || done === items.length) {
        console.log(`[Download] ${done}/${items.length} (new:${downloaded}, cached:${cached}, fail:${failed})`);
      }
    }
  }

  await Promise.all(Array.from({ length: 8 }, () => worker()));
  return items.filter((it) => fs.existsSync(it._localPath) && fs.statSync(it._localPath).size > 2500);
}

async function main() {
  const [aigs, ssef, gema] = await Promise.all([
    fetchAigsAll(),
    fetchSsefCurated(),
    fetchGemaCurated(),
  ]);

  const allNew = [...aigs, ...ssef, ...gema];
  const labCounters = {};
  for (const it of allNew) {
    const labKey = it.sourceLab === "AIGS" ? "AIGS" : it.sourceLab === "SSEF" ? "SSEF" : "GEMA";
    const catKey = it.gemCategory.slice(0, 3).toUpperCase();
    const k = `${labKey}-${catKey}`;
    labCounters[k] = (labCounters[k] || 0) + 1;
    it.id = `${k}-${String(labCounters[k]).padStart(4, "0")}`;
  }

  console.log(`\nTotal new multi-lab items collected: ${allNew.length} (AIGS:${aigs.length}, SSEF:${ssef.length}, Gem-A:${gema.length})`);
  const validNew = await downloadThumbs(allNew);
  console.log(`Valid downloaded images: ${validNew.length}/${allNew.length}`);

  // 抽出新樣本 DINOv2-small 雙向量
  console.log(`\nRunning Meta DINOv2-small (q8) on ${validNew.length} new multi-lab photomicrographs...`);
  env.allowLocalModels = false;
  const extractor = await pipeline("image-feature-extraction", "Xenova/dinov2-small", { dtype: "q8" });

  const DIM = 384;
  const newCls = new Float32Array(validNew.length * DIM);
  const newPatch = new Float32Array(validNew.length * DIM);
  const keptNew = [];
  const t0 = Date.now();

  for (let i = 0; i < validNew.length; i++) {
    const item = validNew[i];
    try {
      const out = await extractor(item._localPath);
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

      const idxOut = keptNew.length;
      newCls.set(clsNorm, idxOut * DIM);
      newPatch.set(patchNorm, idxOut * DIM);
      const cleanItem = { ...item };
      delete cleanItem._localPath;
      keptNew.push(cleanItem);
    } catch (e) {
      console.warn(`  Skipped unreadable ${item.id}: ${e.message}`);
    }

    if ((i + 1) % 80 === 0 || i + 1 === validNew.length) {
      const sec = (Date.now() - t0) / 1000;
      console.log(`[Embed] ${i + 1}/${validNew.length} (${((i + 1) / sec).toFixed(1)} img/s)`);
    }
  }

  const finalNewCls = newCls.subarray(0, keptNew.length * DIM);
  const finalNewPatch = newPatch.subarray(0, keptNew.length * DIM);
  fs.writeFileSync(path.join(MULTI_CACHE, "multilab_cls_f32.bin"), Buffer.from(finalNewCls.buffer, finalNewCls.byteOffset, finalNewCls.byteLength));
  fs.writeFileSync(path.join(MULTI_CACHE, "multilab_patch_f32.bin"), Buffer.from(finalNewPatch.buffer, finalNewPatch.byteOffset, finalNewPatch.byteLength));
  fs.writeFileSync(path.join(MULTI_CACHE, "multilab_catalog.json"), JSON.stringify(keptNew), "utf8");

  // 合併 Lotus Hyperion (1,863) + AIGS + SSEF + Gem-A
  console.log("\nMerging Lotus Hyperion (1,863) + AIGS + SSEF + Gem-A into unified DINOv2 index...");
  const lotusCatalog = JSON.parse(fs.readFileSync(path.join(LOTUS_CACHE, "lotus_indexed_catalog.json"), "utf8")).map(
    (item) => ({ ...item, sourceLab: "Lotus Hyperion" })
  );
  const lClsBuf = fs.readFileSync(path.join(LOTUS_CACHE, "lotus_cls_f32.bin"));
  const lPatchBuf = fs.readFileSync(path.join(LOTUS_CACHE, "lotus_patch_f32.bin"));
  const lotusCls = new Float32Array(lClsBuf.buffer, lClsBuf.byteOffset, lClsBuf.byteLength / 4);
  const lotusPatch = new Float32Array(lPatchBuf.buffer, lPatchBuf.byteOffset, lPatchBuf.byteLength / 4);

  const mergedCatalog = [...lotusCatalog, ...keptNew];
  const N = mergedCatalog.length;
  const mergedCls = new Float32Array(N * DIM);
  const mergedPatch = new Float32Array(N * DIM);
  mergedCls.set(lotusCls, 0);
  mergedCls.set(finalNewCls, lotusCatalog.length * DIM);
  mergedPatch.set(lotusPatch, 0);
  mergedPatch.set(finalNewPatch, lotusCatalog.length * DIM);

  fs.writeFileSync(path.join(MERGED_CACHE, "merged_cls_f32.bin"), Buffer.from(mergedCls.buffer));
  fs.writeFileSync(path.join(MERGED_CACHE, "merged_patch_f32.bin"), Buffer.from(mergedPatch.buffer));
  fs.writeFileSync(path.join(MERGED_CACHE, "merged_catalog.json"), JSON.stringify(mergedCatalog), "utf8");

  // 冠軍融合配置 0.35 CLS + 0.65 MeanPatch (384D) + int8 量化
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

  const labCounts = {};
  const categoryCounts = {};
  for (const it of mergedCatalog) {
    labCounts[it.sourceLab] = (labCounts[it.sourceLab] || 0) + 1;
    categoryCounts[it.gemCategory] = (categoryCounts[it.gemCategory] || 0) + 1;
  }

  const meta = {
    model: "Xenova/dinov2-small",
    dtype: "q8",
    count: N,
    dim: DIM,
    wCls: W_CLS,
    wPatch: W_PATCH,
    concat: false,
    quantScale,
    source: "Lotus Hyperion + AIGS + SSEF + Gem-A",
    labCounts,
    categoryCounts,
    builtAt: new Date().toISOString(),
  };

  fs.writeFileSync(path.join(PUBLIC_DATA, "lotus-embeddings-i8.bin"), Buffer.from(quantI8.buffer));
  fs.writeFileSync(path.join(PUBLIC_DATA, "lotus-catalog.json"), JSON.stringify(mergedCatalog), "utf8");
  fs.writeFileSync(path.join(PUBLIC_DATA, "lotus-index-meta.json"), JSON.stringify(meta, null, 2), "utf8");

  console.log("\n=== MULTI-LAB UNIFIED INDEX COMPLETE ===");
  console.log("Total:", N);
  console.log("By Lab:", labCounts);
  console.log("By Gem:", categoryCounts);
  console.log(`Embeddings binary size: ${(quantI8.byteLength / 1024).toFixed(1)} KB`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
