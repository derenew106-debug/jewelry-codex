/**
 * Step 2：
 * 1. 從 GGTL Laboratories（瑞士/列支敦斯登）、AGL（美國）、GRS（瑞士）、SSEF（擴充紅藍寶/尖晶/碧璽/珍珠/亞歷山大）
 *    抓取經嚴格過濾之真實實驗室顯微實拍原圖（100% 驗證 Referer 可直讀、排除人物/光譜/礦區照）。
 * 2. 嚴格清洗既有 AIGS 標籤：未明言 unheated / no heat / untreated 者不得誤標為「天然無燒」，改為「處理未載明」，避免汙染無燒/有燒判讀！
 * 3. 輸出統一乾淨之全庫中繼目錄與本機圖檔路徑清單（scripts/master-catalog.json），供 Step 3–4 進行多模型與特徵演算法盲測！
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(
  "c:/Users/user/Desktop/大千AI百寶袋/鑑定 收購品處理系統.手錶價格追蹤 採購外出系統/珠寶鑑定法典"
);
const LOTUS_CACHE = path.join(ROOT, "scripts/lotus-cache");
const MULTI_CACHE = path.join(ROOT, "scripts/multilab-cache");
const EXTRA_CACHE = path.join(ROOT, "scripts/extralab-cache");
const EXTRA_THUMBS = path.join(EXTRA_CACHE, "thumbs");
fs.mkdirSync(EXTRA_THUMBS, { recursive: true });

function decodeEntities(s) {
  return (s || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#039;|&apos;|&#8217;|&#8216;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&mdash;|&#8212;/g, "—")
    .replace(/&ndash;|&#8211;/g, "–")
    .replace(/\s+/g, " ")
    .trim();
}

function mapGemFromText(text, fallback = "other_colored") {
  const s = (text || "").toLowerCase();
  if (/\bdiamond\b/.test(s)) {
    if (/\bsynthetic|cvd|hpht[- ]grown|lab[- ]grown\b/.test(s))
      return { gemCategory: "diamond", gemZh: "合成鑽石", gemRaw: "Synthetic Diamond" };
    if (/\bmoissanite\b/.test(s))
      return { gemCategory: "diamond", gemZh: "莫桑石（鑽石仿品）", gemRaw: "Synthetic Moissanite" };
    return { gemCategory: "diamond", gemZh: "鑽石", gemRaw: "Diamond" };
  }
  if (/\bemerald\b/.test(s)) {
    if (/\bsynthetic|hydrothermal|flux[- ]grown\b/.test(s))
      return { gemCategory: "emerald", gemZh: "合成祖母綠", gemRaw: "Synthetic Emerald" };
    return { gemCategory: "emerald", gemZh: "祖母綠", gemRaw: "Emerald" };
  }
  if (/\bruby|rubies\b/.test(s)) {
    if (/\bsynthetic|flame[- ]?fusion|verneuil|flux[- ]?grown|hydrothermal\b/.test(s))
      return { gemCategory: "ruby", gemZh: "合成紅寶石", gemRaw: "Synthetic Ruby" };
    if (/\blead[- ]?glass|glass[- ]?fill|te2\b|cavity[- ]?fill|artificial glassy\b/.test(s))
      return { gemCategory: "ruby", gemZh: "玻璃充填紅寶石", gemRaw: "Glass-Filled Ruby" };
    return { gemCategory: "ruby", gemZh: "紅寶石", gemRaw: "Ruby" };
  }
  if (/\bsapphire|padparadscha\b/.test(s)) {
    if (/\bsynthetic|flame[- ]?fusion|verneuil|flux[- ]?grown|hydrothermal\b/.test(s))
      return { gemCategory: "sapphire", gemZh: "合成藍寶石", gemRaw: "Synthetic Sapphire" };
    if (/\bpadparadscha\b/.test(s))
      return { gemCategory: "sapphire", gemZh: "帕帕拉夏剛玉", gemRaw: "Padparadscha Sapphire" };
    return { gemCategory: "sapphire", gemZh: "藍寶石", gemRaw: "Sapphire" };
  }
  if (/\bspinel\b/.test(s)) {
    if (/\bsynthetic|flame[- ]?fusion|flux\b/.test(s))
      return { gemCategory: "spinel", gemZh: "合成尖晶石", gemRaw: "Synthetic Spinel" };
    return { gemCategory: "spinel", gemZh: "尖晶石", gemRaw: "Spinel" };
  }
  if (/\bjadeite|fei[- ]?cui|omphacite|kosmochlor\b/.test(s))
    return { gemCategory: "jadeite", gemZh: "翡翠", gemRaw: "Jadeite / Fei Cui" };
  if (/\bnephrite\b/.test(s))
    return { gemCategory: "nephrite", gemZh: "和田玉／軟玉", gemRaw: "Nephrite" };
  if (/\bpara[ií]ba|tourmaline|elbaite|rubellite\b/.test(s))
    return { gemCategory: "tourmaline", gemZh: /\bpara[ií]ba\b/.test(s) ? "帕拉伊巴碧璽" : "碧璽", gemRaw: "Tourmaline" };
  if (/\balexandrite|chrysoberyl\b/.test(s))
    return { gemCategory: "alexandrite", gemZh: /\balexandrite\b/.test(s) ? "亞歷山大變色石" : "金綠寶石", gemRaw: "Alexandrite / Chrysoberyl" };
  if (/\bgarnet|demantoid|tsavorite|spessartine|grossular|almandine|pyrope|rhodolite\b/.test(s))
    return { gemCategory: "garnet", gemZh: /\bdemantoid\b/.test(s) ? "翠榴石" : /\btsavorite\b/.test(s) ? "沙弗萊" : "石榴石", gemRaw: "Garnet" };
  if (/\bquartz|amethyst|citrine|rock crystal|chalcedony|agate\b/.test(s))
    return { gemCategory: "quartz", gemZh: /\bamethyst\b/.test(s) ? "紫水晶" : "水晶／石英", gemRaw: "Quartz" };
  if (/\bpearl\b/.test(s))
    return { gemCategory: "pearl", gemZh: "珍珠", gemRaw: "Pearl" };
  if (/\bperidot|forsterite|olivine\b/.test(s))
    return { gemCategory: "other_colored", gemZh: "橄欖石", gemRaw: "Peridot" };
  if (/\btopaz\b/.test(s)) return { gemCategory: "other_colored", gemZh: "拓帕石", gemRaw: "Topaz" };
  if (/\bzircon\b/.test(s)) return { gemCategory: "other_colored", gemZh: "鋯石", gemRaw: "Zircon" };
  if (/\btanzanite|zoisite\b/.test(s)) return { gemCategory: "other_colored", gemZh: "丹泉石", gemRaw: "Tanzanite" };
  if (/\baquamarine|morganite|beryl\b/.test(s)) return { gemCategory: "other_colored", gemZh: "海藍寶／綠柱石", gemRaw: "Beryl" };
  if (/\bopal\b/.test(s)) return { gemCategory: "other_colored", gemZh: "歐泊／蛋白石", gemRaw: "Opal" };
  return { gemCategory: fallback, gemZh: "彩色寶石", gemRaw: "Gemstone" };
}

/**
 * 嚴格狀態分類器（杜絕把未載明處理者誤標為「無燒」！）
 */
function classifyStatusStrict(text, forceSynthetic = false) {
  const s = (text || "").toLowerCase();
  if (
    forceSynthetic ||
    /\b(synthetic|flame[- ]?fusion|verneuil|flux[- ]?grown|hydrothermal|czochralski|cvd|hpht[- ]grown|lab[- ]?grown|laboratory[- ]?grown|assembled|doublet|triplet|man[- ]?made|imitation|simulant|moissanite|chatham|gilson|kashan|ramaura|biron|tairus|knischka)\b/i.test(
      s
    )
  ) {
    let enh = "Synthetic / Man-Made";
    if (/flame[- ]?fusion|verneuil/i.test(s)) enh = "Flame-Fusion Synthetic";
    else if (/flux/i.test(s)) enh = "Flux-Grown Synthetic";
    else if (/hydrothermal/i.test(s)) enh = "Hydrothermal Synthetic";
    else if (/cvd/i.test(s)) enh = "CVD Synthetic";
    else if (/hpht/i.test(s)) enh = "HPHT Synthetic";
    else if (/moissanite/i.test(s)) enh = "Synthetic Moissanite (Imitation)";
    else if (/doublet|triplet|assembled/i.test(s)) enh = "Assembled (Doublet/Triplet)";
    return { statusTag: "synthetic", statusZh: "合成／人造／拼合", enhancement: enh };
  }
  if (/\b(lead[- ]?glass|glass[- ]?fill|glass[- ]?cavity|artificial glassy|cobalt[- ]?glass|yehuda|te2\b|cavity[- ]?filling|c2\b)\b/i.test(s)) {
    return { statusTag: "lead_glass", statusZh: "鉛玻璃／玻璃裂隙充填", enhancement: "Glass / Cavity Filled" };
  }
  if (/\b(beryllium|be[- ]?diffus|titanium[- ]?diffus|surface[- ]?diffus|lattice[- ]?diffus|diffused)\b/i.test(s)) {
    return { statusTag: "diffused", statusZh: "熱擴散處理（Be/Ti 擴散）", enhancement: "Diffusion Treated" };
  }
  if (/\b(dyed|dye\b|c[- ]?jade|b\+c|coating|coated|quench[- ]?crackl|sugar[- ]?acid)\b/i.test(s)) {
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
  if (/\b(flux[- ]?heal|fissure[- ]?heal|heat.*flux|borax|h\(c\)|h\(d\))\b/i.test(s)) {
    return { statusTag: "heated_flux", statusZh: "高溫助熔劑癒合加熱", enhancement: "Heated + Flux Healing" };
  }
  if (
    /\b(heated|heat[- ]?treat|thermal[- ]?enhanc|burnt|melted|discoid|tension halo|snowball|hpht[- ]treat|laser[- ]drill|te1\b|te3\b|te4\b|h\(a\)|h\(b\))\b/i.test(
      s
    ) &&
    !/\bunheated|no heat|not heated|nte\b|no thermal\b/i.test(s)
  ) {
    return { statusTag: "heated", statusZh: "熱處理（有燒／加熱痕）", enhancement: "Heated / Thermal Treated" };
  }
  if (/\b(irradiat|radiation)\b/i.test(s)) {
    return { statusTag: "irradiated", statusZh: "輻照處理", enhancement: "Irradiated" };
  }
  // 嚴格要求明確載明無燒／無處理／NTE／A貨／Type Ia天然，才可標為 natural_unheated！
  if (/\b(unheated|no heat|not heated|nte\b|no thermal|untreated|no oil|unoiled|a[- ]?jade|type ia diamond|natural diamond|natural pearl|natural ruby|natural sapphire|natural emerald|natural spinel)\b/i.test(s)) {
    return { statusTag: "natural_unheated", statusZh: "天然無處理（無燒）", enhancement: "Unheated / Untreated" };
  }
  return { statusTag: "unspecified", statusZh: "天然（處理未載明）", enhancement: "Unspecified" };
}

function detectOrigin(text) {
  const s = text || "";
  const map = [
    [/Mogok/i, "Myanmar (Mogok)", "緬甸抹谷（Mogok）"],
    [/Mong Hsu/i, "Myanmar (Mong Hsu)", "緬甸孟蘇（Mong Hsu）"],
    [/Myanmar|Burma/i, "Myanmar", "緬甸（Myanmar）"],
    [/Mozambique|Montepuez/i, "Mozambique", "莫三比克（Mozambique）"],
    [/Kashmir/i, "Kashmir", "喀什米爾（Kashmir）"],
    [/Sri Lanka|Ceylon/i, "Sri Lanka", "斯里蘭卡（Ceylon）"],
    [/Madagascar|Ilakaka|Didy/i, "Madagascar", "馬達加斯加（Madagascar）"],
    [/Muzo/i, "Colombia (Muzo)", "哥倫比亞木佐（Muzo）"],
    [/Chivor/i, "Colombia (Chivor)", "哥倫比亞契沃爾（Chivor）"],
    [/Colombia/i, "Colombia", "哥倫比亞（Colombia）"],
    [/Zambia|Kafubu|Kagem|Musakashi/i, "Zambia", "尚比亞（Zambia）"],
    [/Brazil|Para[ií]ba|Minas Gerais/i, "Brazil", "巴西（Brazil）"],
    [/Panjshir|Afghanistan/i, "Afghanistan", "阿富汗（Afghanistan）"],
    [/Swat|Pakistan/i, "Pakistan", "巴基斯坦（Pakistan）"],
    [/Ethiopia/i, "Ethiopia", "衣索比亞（Ethiopia）"],
    [/Zimbabwe|Sandawana/i, "Zimbabwe (Sandawana)", "辛巴威（Sandawana）"],
    [/Russia|Ural/i, "Russia", "俄羅斯（Russia）"],
    [/Thailand|Chanthaburi|Kanchanaburi|Cambodia|Pailin/i, "Thailand / Cambodia", "泰國／柬埔寨"],
    [/Vietnam|Luc Yen/i, "Vietnam", "越南（Vietnam）"],
    [/Tanzania|Mahenge|Winza/i, "Tanzania", "坦尚尼亞（Tanzania）"],
    [/Australia/i, "Australia", "澳洲（Australia）"],
    [/Nigeria/i, "Nigeria", "奈及利亞（Nigeria）"],
    [/Tajikistan/i, "Tajikistan", "塔吉克（Tajikistan）"],
    [/Laos|Attapeu/i, "Laos", "寮國（Laos）"],
    [/Montana|USA/i, "USA", "美國（USA）"],
    [/Kenya/i, "Kenya", "肯亞（Kenya）"],
    [/Guatemala/i, "Guatemala", "瓜地馬拉（Guatemala）"],
    [/China|Xinjiang/i, "China", "中國（China）"],
  ];
  for (const [re, en, zh] of map) {
    if (re.test(s)) return { origin: en, originZh: zh };
  }
  return { origin: "Unspecified", originZh: "產地未定／通用" };
}

// =========================================================================
// 1. GGTL Laboratories（瑞士/列支敦斯登，121 篇英文研究與每週包裹體專欄）
// =========================================================================
async function fetchGgtl() {
  console.log("Fetching GGTL sitemap...");
  const xml = await (await fetch("https://www.ggtl-lab.org/sitemap.xml", { headers: { "User-Agent": "Mozilla/5.0" } })).text();
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => m[1])
    .filter(
      (u) =>
        u.includes("/en/news/") &&
        !/webinar|conference|followers|instagram|podcast|holiday|christmas|opening|job|hiring|show-|fair|exhibition|award|horn|cup-|necklace|pendant|book/i.test(
          u
        )
    );
  console.log(`[GGTL] Scanning ${urls.length} gemological articles...`);

  const items = [];
  const seenImg = new Set();
  let cur = 0;

  async function worker() {
    while (cur < urls.length) {
      const url = urls[cur++];
      try {
        const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(10000) });
        if (!res.ok) continue;
        const html = await res.text();
        const title = decodeEntities(((html.match(/<title>([^<]+)<\/title>/i) || [])[1] || "").replace(/\s*\|\s*GGTL.*$/i, ""));
        // 抽取文章主體段落文字作為語境
        const mainMatch = html.match(/<article[\s\S]*?<\/article>/i) || html.match(/<main[\s\S]*?<\/main>/i);
        const body = mainMatch ? mainMatch[0] : html;
        const bodyText = decodeEntities(body.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, " "));

        // 只取 /sites/default/files/styles/news_full 或 /sites/default/files/20 實拍圖
        const imgs = [...body.matchAll(/<img[^>]+src=["']([^"']+)["'][^>]*>/gi)]
          .map((m) => ({
            src: m[1],
            alt: decodeEntities(((m[0].match(/alt=["']([^"']*)["']/i) || [])[1] || "")),
          }))
          .filter(
            (im) =>
              /\/sites\/default\/files\//i.test(im.src) &&
              !/inline-images|logo|icon|linkedin|instagram|youtube|yt\.png|facebook|portrait|banner|staff|team/i.test(im.src) &&
              /\.(jpg|jpeg|png|webp)(\?|$)/i.test(im.src)
          );

        let perArt = 0;
        for (const im of imgs) {
          if (perArt >= 2) break;
          const abs = im.src.startsWith("http") ? im.src : `https://ggtl-lab.org${im.src}`;
          if (seenImg.has(abs)) continue;

          const ctx = `${title} ${im.alt} ${bodyText.slice(0, 500)}`;
          // 嚴格確認是顯微包裹體／處理／合成／結構觀察（非純外觀商品或光譜圖）
          if (/\b(spectrum|spectra|ftir|raman|uv-vis|plot|graph|chart|diagram|map|webinar|symposium|conference|poster)\b/i.test(im.alt)) continue;
          const isMicro =
            /week-\d+/i.test(im.src) ||
            /\b(inclusion|microscop|photomicrograph|darkfield|brightfield|polarized|bubble|needle|crystal|fracture|fissure|filling|resin|glassy|cavity|flame[- ]?fusion|quench|growth|zoning|dendritic|boehmite|comet|silk|flame pattern|synthetic|hpht|cvd|moissanite|te2|nte|c2)\b/i.test(
              `${title} ${im.alt} ${im.src}`
            );
          if (!isMicro) continue;

          seenImg.add(abs);
          perArt++;
          const gemInfo = mapGemFromText(`${title} ${im.alt}`, "other_colored");
          const statusInfo = classifyStatusStrict(`${title} ${im.alt} ${bodyText.slice(0, 400)}`, false);
          const origInfo =
            statusInfo.statusTag === "synthetic"
              ? { origin: "Laboratory-Grown", originZh: "實驗室合成（無自然產地）" }
              : detectOrigin(`${title} ${im.alt} ${bodyText.slice(0, 350)}`);

          items.push({
            sourceLab: "GGTL",
            pageUrl: url,
            thumbUrl: abs,
            fullUrl: abs,
            gemCategory: gemInfo.gemCategory,
            gemRaw: `${gemInfo.gemRaw} (GGTL)`,
            gemZh: gemInfo.gemZh,
            origin: origInfo.origin,
            originZh: origInfo.originZh,
            enhancement: statusInfo.enhancement,
            statusTag: statusInfo.statusTag,
            statusZh: statusInfo.statusZh,
            lighting: /darkfield/i.test(ctx)
              ? "Darkfield"
              : /polar/i.test(ctx)
              ? "Crossed Polars"
              : /brightfield/i.test(ctx)
              ? "Brightfield"
              : "Microscope",
            fov: "",
            photographer: "GGTL Laboratories (Switzerland / Liechtenstein)",
            description: `${title}${im.alt ? ` — ${im.alt}` : ""}`,
            reference: `GGTL Laboratories: ${title}`,
          });
        }
      } catch {
        // skip
      }
    }
  }
  await Promise.all(Array.from({ length: 5 }, () => worker()));
  console.log(`[GGTL] Extracted ${items.length} real photomicrographs`);
  return items;
}

// =========================================================================
// 2. AGL（美國彩寶權威實驗室）
// =========================================================================
async function fetchAgl() {
  console.log("Fetching AGL sitemap...");
  const xml = await (await fetch("https://aglgemlab.com/sitemap.xml", { headers: { "User-Agent": "Mozilla/5.0" } })).text();
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => m[1])
    .filter(
      (u) =>
        u.includes("/news/") &&
        !/acquisition|webinar|maharajas|new-york-times|announcement|award|holiday|show|tucson|hong-kong|press|covid|relocat/i.test(u)
    );
  console.log(`[AGL] Scanning ${urls.length} articles...`);

  const items = [];
  const seenImg = new Set();
  for (const url of urls) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(10000) });
      if (!res.ok) continue;
      const html = await res.text();
      const title = decodeEntities(((html.match(/<title>([^<]+)<\/title>/i) || [])[1] || "").replace(/\s*[-–|]\s*AGL.*$/i, ""));
      const figs = [...html.matchAll(/<figure[\s\S]*?<\/figure>/gi)].map((m) => m[0]);
      let perArt = 0;
      for (const f of figs) {
        if (perArt >= 3) break;
        const srcM = f.match(/(?:data-src|src)=["']([^"']+)["']/i);
        if (!srcM) continue;
        let imgUrl = srcM[1];
        if (imgUrl.startsWith("//")) imgUrl = `https:${imgUrl}`;
        if (!imgUrl.startsWith("http")) continue;
        if (/AGL\+Header|logo|icon|avatar|portrait/i.test(imgUrl)) continue;
        if (seenImg.has(imgUrl)) continue;

        const capM = f.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i);
        const altM = f.match(/alt=["']([^"']*)["']/i);
        const caption = decodeEntities(((capM ? capM[1] : "") || (altM ? altM[1] : "")).replace(/<[^>]+>/g, " "));
        const ctx = `${title} ${caption}`;
        if (!/\b(inclusion|microscop|photomicrograph|petroleum|crystal|copper|silk|heated|unheated|imitation|synthetic|star|ruby|sapphire|spinel|emerald|scapolite|magnetite|needle|halo)\b/i.test(ctx)) {
          continue;
        }
        if (/\b(spectrum|plot|graph|chart|map|table|portrait|author|booth|show)\b/i.test(caption)) continue;

        seenImg.add(imgUrl);
        perArt++;
        const gemInfo = mapGemFromText(ctx, "other_colored");
        const statusInfo = classifyStatusStrict(ctx, false);
        const origInfo = detectOrigin(ctx);
        items.push({
          sourceLab: "AGL",
          pageUrl: url,
          thumbUrl: imgUrl,
          fullUrl: imgUrl,
          gemCategory: gemInfo.gemCategory,
          gemRaw: `${gemInfo.gemRaw} (AGL)`,
          gemZh: gemInfo.gemZh,
          origin: origInfo.origin,
          originZh: origInfo.originZh,
          enhancement: statusInfo.enhancement,
          statusTag: statusInfo.statusTag,
          statusZh: statusInfo.statusZh,
          lighting: "Microscope",
          fov: "",
          photographer: "American Gemological Laboratories (AGL)",
          description: `${title}${caption ? ` — ${caption}` : ""}`,
          reference: `AGL Gemological Research: ${title}`,
        });
      }
    } catch {
      // skip
    }
  }
  console.log(`[AGL] Extracted ${items.length} real photomicrographs`);
  return items;
}

// =========================================================================
// 3. SSEF 擴充（補齊 Ruby / Sapphire / Spinel / Tourmaline / Alexandrite / Pearl 顯微圖）
// =========================================================================
async function fetchSsefExtra(existingUrls) {
  console.log("Fetching SSEF remaining gem articles...");
  const xml = await (await fetch("https://www.ssef.ch/post-sitemap.xml", { headers: { "User-Agent": "Mozilla/5.0" } })).text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const targets = locs.filter(
    (u) =>
      /(ruby|rubies|sapphire|spinel|tourmaline|paraiba|alexandrite|chrysoberyl|garnet|peridot|pearl)/i.test(u) &&
      !/(scholarship|auction|podcast|award|course|director|webinar|exhibition|conference|show|appointment|anniversary|facette-20)/i.test(u)
  );
  console.log(`[SSEF Extra] Scanning ${targets.length} articles...`);

  const items = [];
  const seenImg = new Set(existingUrls);
  let cur = 0;

  async function worker() {
    while (cur < targets.length) {
      const url = targets[cur++];
      try {
        const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(10000) });
        if (!res.ok) continue;
        const html = await res.text();
        const title = decodeEntities(((html.match(/<title>([^<]+)<\/title>/i) || [])[1] || "").replace(/\s*[-–|]\s*SSEF.*$/i, ""));
        const figs = [...html.matchAll(/<figure[\s\S]*?<\/figure>/gi)].map((m) => m[0]);
        let perArt = 0;
        for (const f of figs) {
          if (perArt >= 3) break;
          const capM = f.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i);
          const srcM = f.match(/<img[^>]+src=["']([^"']+)["']/i);
          if (!srcM || !capM) continue;
          const imgUrl = srcM[1].startsWith("http") ? srcM[1] : `https://www.ssef.ch${srcM[1]}`;
          if (seenImg.has(imgUrl)) continue;
          if (/logo|favicon|scholarship|portrait|press-and-web|hong-kong|award|team|facette/i.test(imgUrl)) continue;
          const caption = decodeEntities(capM[1].replace(/<[^>]+>/g, " "));
          if (caption.length < 22) continue;
          if (/\b(spectrum|spectra|ftir|raman|uv-vis|edxrf|plot|graph|chart|diagram|map|table|ring|necklace|bracelet|brooch|earring|dr\.|professor|author|course|conference|building|instrument|spectrometer|laboratory|rough|crystal parcel|mine|miner)\b/i.test(caption)) {
            continue;
          }
          if (!/\b(microscop|photomicrograph|microphoto|inclusion|silk|needle|fissure|fracture|filling|resin|oil|glass|flux|heated|unheated|discoid|halo|fingerprint|crystal|twinning|growth|zoning|fluorescence|flame|x-ray|radiograph|bubble|tube|feather)\b/i.test(caption)) {
            continue;
          }
          seenImg.add(imgUrl);
          perArt++;
          const gemInfo = mapGemFromText(`${title} ${caption}`, "other_colored");
          const statusInfo = classifyStatusStrict(`${title} ${caption}`, false);
          const origInfo =
            statusInfo.statusTag === "synthetic"
              ? { origin: "Laboratory-Grown", originZh: "實驗室合成（無自然產地）" }
              : detectOrigin(`${title} ${caption}`);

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
  console.log(`[SSEF Extra] Extracted ${items.length} real photomicrographs`);
  return items;
}

// =========================================================================
// 4. 下載新增實拍圖並合併既有 Lotus + 清洗後 AIGS + SSEF + Gem-A → scripts/master-catalog.json
// =========================================================================
async function downloadExtra(items) {
  let idx = 0;
  let okCnt = 0;
  let failCnt = 0;

  async function worker() {
    while (idx < items.length) {
      const it = items[idx++];
      const ext = it.thumbUrl.toLowerCase().includes(".png") ? "png" : it.thumbUrl.toLowerCase().includes(".webp") ? "webp" : "jpg";
      const fp = path.join(EXTRA_THUMBS, `${it.id}.${ext}`);
      it.localPath = fp;
      if (fs.existsSync(fp) && fs.statSync(fp).size > 2500) {
        okCnt++;
        continue;
      }
      let ok = false;
      for (let a = 1; a <= 3; a++) {
        try {
          const r = await fetch(it.thumbUrl, {
            headers: { "User-Agent": "Mozilla/5.0", Referer: "http://127.0.0.1:3010/" },
            signal: AbortSignal.timeout(12000),
          });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          const buf = Buffer.from(await r.arrayBuffer());
          if (buf.length < 2500) throw new Error("small");
          fs.writeFileSync(fp, buf);
          okCnt++;
          ok = true;
          break;
        } catch {
          await new Promise((res) => setTimeout(res, 400 * a));
        }
      }
      if (!ok) failCnt++;
    }
  }
  await Promise.all(Array.from({ length: 6 }, () => worker()));
  console.log(`[Extra Download] ok=${okCnt}, fail=${failCnt}`);
  return items.filter((it) => fs.existsSync(it.localPath) && fs.statSync(it.localPath).size > 2500);
}

async function main() {
  // 讀取現有已驗證之 public/data/lotus-catalog.json（含 1863 Lotus + 480 AIGS + 18 SSEF + 5 Gem-A）
  const existing = JSON.parse(fs.readFileSync(path.join(ROOT, "public/data/lotus-catalog.json"), "utf8"));
  const existingUrls = new Set(existing.map((x) => x.thumbUrl));

  // 嚴格清洗 AIGS 標籤：未明言 unheated / no heat / untreated 者不得誤標為 natural_unheated！
  let aigsRelabeled = 0;
  const cleanedExisting = existing.map((item) => {
    const out = { ...item };
    // 補回本機檔案路徑
    if (out.sourceLab === "Lotus Hyperion") {
      out.localPath = path.join(LOTUS_CACHE, "thumbs", `${out.id}.jpg`);
    } else {
      for (const ext of ["jpg", "png", "webp"]) {
        const p = path.join(MULTI_CACHE, "thumbs", `${out.id}.${ext}`);
        if (fs.existsSync(p)) {
          out.localPath = p;
          break;
        }
      }
    }
    if (out.sourceLab === "AIGS" && out.statusTag === "natural_unheated") {
      const desc = (out.description || "").toLowerCase();
      const explicitNaturalOrUnheated =
        /\b(unheated|no heat|not heated|untreated|no oil|unoiled|natural diamond|natural ruby|natural sapphire|natural emerald|natural spinel|natural atoll|natural crystal)\b/i.test(
          desc
        ) || out.enhancement === "Natural / Unheated";
      if (!explicitNaturalOrUnheated || desc.trim().length < 8) {
        out.statusTag = "unspecified";
        out.statusZh = "天然（處理未載明）";
        out.enhancement = "Unspecified Treatment";
        aigsRelabeled++;
      }
    }
    return out;
  });
  console.log(`Cleaned AIGS unlabeled items (moved natural_unheated -> unspecified): ${aigsRelabeled}`);

  const [ggtl, agl, ssefExtra] = await Promise.all([
    fetchGgtl(),
    fetchAgl(),
    fetchSsefExtra(existingUrls),
  ]);

  const newAll = [...ggtl, ...agl, ...ssefExtra];
  const counters = {};
  for (const it of newAll) {
    const lp = it.sourceLab.toUpperCase().replace(/[^A-Z]/g, "");
    const cp = it.gemCategory.slice(0, 3).toUpperCase();
    const k = `${lp}-${cp}`;
    counters[k] = (counters[k] || 0) + 1;
    // 避開既有 SSEF 編號衝突，加 X 前綴（SSEF-EME-X001）
    const numStr = lp === "SSEF" ? `X${String(counters[k]).padStart(3, "0")}` : String(counters[k]).padStart(4, "0");
    it.id = `${k}-${numStr}`;
  }

  const validExtra = await downloadExtra(newAll);
  const master = [...cleanedExisting, ...validExtra].filter((it) => it.localPath && fs.existsSync(it.localPath));

  const labCounts = {};
  const gemCounts = {};
  for (const it of master) {
    labCounts[it.sourceLab] = (labCounts[it.sourceLab] || 0) + 1;
    gemCounts[it.gemCategory] = (gemCounts[it.gemCategory] || 0) + 1;
  }

  fs.writeFileSync(path.join(ROOT, "scripts/master-catalog.json"), JSON.stringify(master, null, 2), "utf8");
  console.log(`\n=== MASTER CATALOG READY ===`);
  console.log(`Total valid local images: ${master.length}`);
  console.log(`By Lab:`, labCounts);
  console.log(`By Gem:`, gemCounts);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
