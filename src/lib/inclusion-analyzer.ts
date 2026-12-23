import { INCLUSION_ATLAS } from "@/data/inclusions";
import type { GemCategoryId, InclusionEntry } from "@/types/codex";

export type LightingGuess = "darkfield" | "brightfield" | "immersion";
export type DominantHueGuess =
  | "red"
  | "blue"
  | "green"
  | "colorless"
  | "yellow_orange"
  | "purple_cyan";

export interface InclusionImageFeatures {
  lightingGuess: LightingGuess;
  lightingLabel: string;
  dominantHue: DominantHueGuess;
  dominantHueLabel: string;
  avgLuma: number;
  /** 電光藍紫或鮮橘高飽和閃光佔比 (0-100) */
  electricFlashPct: number;
  /** 暗場高亮白核 / 雪球白化佔比 (0-100) */
  whiteSnowballPct: number;
  /** 柔和乳白散射霧感 (0-100) */
  milkyHazeScore: number;
  /** 60°/120° 三軸交織金紅石絲線性度 (0-100) */
  triAxisSilkScore: number;
  /** 平行/弧形/人字規則生長條紋集中度 (0-100) */
  parallelLineScore: number;
  /** 細密多向高對比網狀邊緣（B貨酸蝕/C貨染網/助熔劑面紗）(0-100) */
  webNetworkScore: number;
  /** 浸液白底＋環狀橘黃擴散色邊分數 (0-100) */
  immersionOrangeRimScore: number;
  /** 黃綠色礦物包體佔比 (0-100) */
  yellowGreenMineralPct: number;
  /** 深棕黑雲母薄片佔比 (0-100) */
  brownDarkPlatePct: number;
  /** 金色/紅銅金屬高光點佔比 (0-100) */
  copperGoldGlintPct: number;
  /** 深紫藍核心佔比 (0-100) */
  darkCoreVioletPct: number;
  /** 人類可讀之影像偵測重點標籤 */
  summaryTags: string[];
}

export interface InstrumentEvidenceItem {
  id: string;
  instrument:
    | "FTIR"
    | "EDXRF"
    | "GLIS"
    | "PL 光致發光"
    | "532/785 拉曼"
    | "UV-Vis-NIR"
    | "ID100"
    | "UV 燈"
    | "CCF 濾色鏡";
  label: string;
  shortDesc: string;
  severity: "pass" | "warn" | "redflag";
  applicableGems: Array<GemCategoryId | "all">;
}

/**
 * 對應貴實驗室 6 大精密儀器之前段證據字典（可由一路檢查 SOP 自動帶入，或於包裹體頁直接快選）
 */
export const INSTRUMENT_EVIDENCE_ITEMS: InstrumentEvidenceItem[] = [
  // --- FTIR ---
  {
    id: "ftir_cor_unheated",
    instrument: "FTIR",
    label: "FTIR 見無燒礦物峰（高嶺石/水鋁石/3161）",
    shortDesc: "支持剛玉未經高溫加熱",
    severity: "pass",
    applicableGems: ["ruby", "sapphire"],
  },
  {
    id: "ftir_cor_3309",
    instrument: "FTIR",
    label: "FTIR 見 3309+3232+3185 複峰（加熱）",
    shortDesc: "剛玉加熱特徵 OH 吸收系列",
    severity: "warn",
    applicableGems: ["ruby", "sapphire"],
  },
  {
    id: "ftir_cor_hpht",
    instrument: "FTIR",
    label: "FTIR 見 2627/3220（HPHT/Punsiri 高壓燒）",
    shortDesc: "藍寶石高溫高壓加熱特徵",
    severity: "redflag",
    applicableGems: ["sapphire", "ruby"],
  },
  {
    id: "ftir_leadglass",
    instrument: "FTIR",
    label: "FTIR 見 3500/2600/2250 鉛玻璃寬帶",
    shortDesc: "紅寶石高鉛玻璃充填證據",
    severity: "redflag",
    applicableGems: ["ruby"],
  },
  {
    id: "ftir_flat_dry",
    instrument: "FTIR",
    label: "FTIR 透射全平坦無水/無礦物峰",
    shortDesc: "常見於高溫燒、Be 擴散或火焰/助熔劑合成",
    severity: "warn",
    applicableGems: ["ruby", "sapphire", "emerald", "alexandrite"],
  },
  {
    id: "ftir_em_natural_water",
    instrument: "FTIR",
    label: "FTIR 天然無油（5270＋3950–3320 水飽和，3100–2800 光滑）",
    shortDesc: "3280–2400 透光視窗完全無有機油／膠切口",
    severity: "pass",
    applicableGems: ["emerald"],
  },
  {
    id: "ftir_em_cedar_oil",
    instrument: "FTIR",
    label: "FTIR 雪松油充填（2960/2927/2872 切谷，無 3055）",
    shortDesc: "傳統天然油優化（非人工環氧樹脂）",
    severity: "warn",
    applicableGems: ["emerald"],
  },
  {
    id: "ftir_em_hydro",
    instrument: "FTIR",
    label: "FTIR 見 2990/2815/2680 水熱含氯尖峰",
    shortDesc: "強烈指向水熱法合成祖母綠",
    severity: "redflag",
    applicableGems: ["emerald"],
  },
  {
    id: "ftir_resin_oil",
    instrument: "FTIR",
    label: "FTIR 檢出 3055/1735/1608 樹脂或油膠峰",
    shortDesc: "裂隙注膠／注油充填（翡翠 B 貨／祖母綠樹脂）",
    severity: "redflag",
    applicableGems: ["emerald", "jadeite", "ruby", "sapphire", "spinel", "tourmaline"],
  },
  {
    id: "ftir_jad_a",
    instrument: "FTIR",
    label: "FTIR 無 3055 與近紅外 4060/4620（支持 A 貨）",
    shortDesc: "排除環氧樹脂 B 貨灌膠",
    severity: "pass",
    applicableGems: ["jadeite"],
  },
  {
    id: "ftir_dia_ia",
    instrument: "FTIR",
    label: "FTIR 呈天然 Type IaAB（1282+1175+1368）",
    shortDesc: "多數天然未改色鑽石類型",
    severity: "pass",
    applicableGems: ["diamond"],
  },
  {
    id: "ftir_dia_iia",
    instrument: "FTIR",
    label: "FTIR 呈 Type IIa（高危！必過 GLIS/PL）",
    shortDesc: "須嚴防 HPHT 改色與 CVD/HPHT 合成",
    severity: "warn",
    applicableGems: ["diamond"],
  },
  {
    id: "ftir_dia_3123",
    instrument: "FTIR",
    label: "FTIR 見 3123 cm⁻¹（未退火 CVD 鐵證）",
    shortDesc: "實驗室 CVD 合成鑽石",
    severity: "redflag",
    applicableGems: ["diamond"],
  },
  {
    id: "ftir_alx_natural",
    instrument: "FTIR",
    label: "FTIR 見 4150/2403/2163 天然結構氫三峰",
    shortDesc: "強力支持天然亞歷山大石",
    severity: "pass",
    applicableGems: ["alexandrite"],
  },
  {
    id: "ftir_dia_irrad",
    instrument: "FTIR",
    label: "FTIR 見 H1b(4935) / H1c(5165) / H1a(1450) 輻照退火",
    shortDesc: "彩鑽人工輻照退火改色證據",
    severity: "redflag",
    applicableGems: ["diamond"],
  },
  {
    id: "ftir_tou_bo3",
    instrument: "FTIR",
    label: "FTIR 反射見 1340/1280 BO₃（確認碧璽、無注膠）",
    shortDesc: "排除磷灰石仿品與裂隙注膠",
    severity: "pass",
    applicableGems: ["tourmaline"],
  },
  {
    id: "ftir_apatite_fake",
    instrument: "FTIR",
    label: "FTIR 反射見 1095/1040 PO₄³⁻（磷灰石仿品！）",
    shortDesc: "缺 1300 BO₃，確認為磷灰石非帕拉伊巴",
    severity: "redflag",
    applicableGems: ["tourmaline"],
  },
  {
    id: "ftir_pearl_natural",
    instrument: "FTIR",
    label: "FTIR 反射見文石 1480/1084（無 1730 覆膜）",
    shortDesc: "天然珍珠／有機本體無樹脂塗層",
    severity: "pass",
    applicableGems: ["pearl", "organic_jade"],
  },
  {
    id: "ftir_pearl_coated",
    instrument: "FTIR",
    label: "FTIR 反射檢出 1730+2925（覆膜／灌膠／仿珠）",
    shortDesc: "珍珠覆膜、穩定化灌膠或塑膠仿品",
    severity: "redflag",
    applicableGems: ["pearl", "organic_jade"],
  },

  // --- EDXRF ---
  {
    id: "edxrf_pb",
    instrument: "EDXRF",
    label: "EDXRF 檢出 Pb（鉛）／Bi（鉍）",
    shortDesc: "高鉛玻璃充填或含鉛助熔劑鐵證",
    severity: "redflag",
    applicableGems: ["ruby", "diamond", "sapphire", "spinel"],
  },
  {
    id: "edxrf_low_fe_high_v",
    instrument: "EDXRF",
    label: "EDXRF 低 Fe、高 V／Cr（變質大理岩型）",
    shortDesc: "支持緬甸抹谷／喀什米爾／斯里蘭卡變質型",
    severity: "pass",
    applicableGems: ["ruby", "sapphire", "emerald"],
  },
  {
    id: "edxrf_high_fe",
    instrument: "EDXRF",
    label: "EDXRF 中高 Fe（莫三比克／尚比亞／玄武岩型）",
    shortDesc: "支持高鐵產地群落（如莫三比克紅寶、尚比亞祖母綠）",
    severity: "pass",
    applicableGems: ["ruby", "sapphire", "emerald"],
  },
  {
    id: "edxrf_low_ga_syn",
    instrument: "EDXRF",
    label: "EDXRF 極低 Ga（<10 ppm）且超純淨",
    shortDesc: "強烈警戒火焰法合成剛玉",
    severity: "redflag",
    applicableGems: ["ruby", "sapphire", "spinel"],
  },
  {
    id: "edxrf_cu_mn",
    instrument: "EDXRF",
    label: "EDXRF 檢出 Cu（銅）＋ Mn（錳）",
    shortDesc: "符合帕拉伊巴碧璽化學定義",
    severity: "pass",
    applicableGems: ["tourmaline"],
  },
  {
    id: "edxrf_syn_metal",
    instrument: "EDXRF",
    label: "EDXRF 檢出 Mo / Pt / Ni / Cl 合成觸媒",
    shortDesc: "高度指向實驗室助熔劑／水熱／HPHT 合成",
    severity: "redflag",
    applicableGems: ["emerald", "alexandrite", "diamond", "ruby", "sapphire"],
  },
  {
    id: "edxrf_pearl_saltwater",
    instrument: "EDXRF",
    label: "EDXRF 高 Sr、極低/無 Mn、無 Ag（海水珠）",
    shortDesc: "支持 Akoya／南洋珠／大溪地天然海水珠",
    severity: "pass",
    applicableGems: ["pearl"],
  },
  {
    id: "edxrf_pearl_fresh_ag",
    instrument: "EDXRF",
    label: "EDXRF 檢出高 Mn（淡水冒充）或 Ag（硝酸銀染黑）",
    shortDesc: "淡水珠混充海水珠或人工銀鹽染黑",
    severity: "redflag",
    applicableGems: ["pearl"],
  },
  {
    id: "edxrf_no_cu_tourm",
    instrument: "EDXRF",
    label: "EDXRF 未檢出 Cu 銅（僅一般藍碧璽或高 Ca+P 磷灰石）",
    shortDesc: "不符帕拉伊巴定義，禁止開立帕拉伊巴",
    severity: "redflag",
    applicableGems: ["tourmaline"],
  },

  // --- GLIS ---
  {
    id: "glis_natural_ok",
    instrument: "GLIS",
    label: "GLIS 生長紋自然、無白堊螢光、無長磷光",
    shortDesc: "通過超短波螢光／磷光檢查",
    severity: "pass",
    applicableGems: ["all"],
  },
  {
    id: "glis_chalky",
    instrument: "GLIS",
    label: "GLIS 見白堊狀藍白／青白螢光",
    shortDesc: "藍寶石高溫熱處理強烈證據",
    severity: "redflag",
    applicableGems: ["sapphire", "ruby"],
  },
  {
    id: "glis_hpht_cross",
    instrument: "GLIS",
    label: "GLIS 見立方八面體十字幾何分區＋長磷光",
    shortDesc: "HPHT 合成鑽石決定性特徵",
    severity: "redflag",
    applicableGems: ["diamond"],
  },
  {
    id: "glis_cvd_layer",
    instrument: "GLIS",
    label: "GLIS 見平行層狀條紋／橘紅粉紅 NV 螢光",
    shortDesc: "CVD 合成鑽石或退火改色特徵",
    severity: "redflag",
    applicableGems: ["diamond"],
  },
  {
    id: "glis_resin_glow",
    instrument: "GLIS",
    label: "GLIS 見密集藍白／綠白裂隙螢光網",
    shortDesc: "翡翠 B 貨灌膠或祖母綠重度注膠佐證",
    severity: "redflag",
    applicableGems: ["jadeite", "emerald"],
  },

  // --- 532/785 拉曼 & PL ---
  {
    id: "raman_natural_ok",
    instrument: "532/785 拉曼",
    label: "532/785 拉曼定種通過、無樹脂 1608、峰形銳利",
    shortDesc: "主體礦物與天然無燒拉曼表現正常",
    severity: "pass",
    applicableGems: ["all"],
  },
  {
    id: "raman_resin_1608",
    instrument: "532/785 拉曼",
    label: "785nm 裂隙打出 1608 cm⁻¹ 環氧樹脂峰",
    shortDesc: "確診裂隙環氧樹脂充填",
    severity: "redflag",
    applicableGems: ["emerald", "ruby", "jadeite", "tourmaline", "spinel"],
  },
  {
    id: "raman_spinel_broad",
    instrument: "532/785 拉曼",
    label: "532nm 尖晶 405 FWHM 明顯展寬（>11 cm⁻¹）",
    shortDesc: "尖晶石熱處理或合成之金標準證據",
    severity: "redflag",
    applicableGems: ["spinel"],
  },
  {
    id: "raman_dia_737_hpht",
    instrument: "532/785 拉曼",
    label: "鑽石 PL 檢出 737 SiV⁻ 或 637>>575 異常窄峰",
    shortDesc: "CVD 合成或 HPHT 改色警訊",
    severity: "redflag",
    applicableGems: ["diamond"],
  },
  {
    id: "raman_jade_simulant",
    instrument: "532/785 拉曼",
    label: "拉曼非硬玉 699（見石英 464／水沫子 507／和田玉 673）",
    shortDesc: "非翡翠仿品，立即拒收",
    severity: "redflag",
    applicableGems: ["jadeite"],
  },
  {
    id: "raman_alx_corundum_fake",
    instrument: "532/785 拉曼",
    label: "拉曼見 417 cm⁻¹ ＋ 694 nm PL（變色合成剛玉冒充！）",
    shortDesc: "非金綠寶石 935，實為變色合成剛玉仿品",
    severity: "redflag",
    applicableGems: ["alexandrite"],
  },
  {
    id: "raman_coral_dyed",
    instrument: "532/785 拉曼",
    label: "拉曼缺 1520/1130 類胡蘿蔔素雙峰＋螢光爆表",
    shortDesc: "染色白珊瑚或非天然色素有機仿品",
    severity: "redflag",
    applicableGems: ["pearl", "organic_jade"],
  },

  // --- UV-Vis-NIR ---
  {
    id: "uvvis_natural_ok",
    instrument: "UV-Vis-NIR",
    label: "UV-Vis 吸收帶吻合天然（無染色寬帶）",
    shortDesc: "致色離子光譜正常",
    severity: "pass",
    applicableGems: ["all"],
  },
  {
    id: "uvvis_em_810_low",
    instrument: "UV-Vis-NIR",
    label: "UV-Vis 810 nm Fe²⁺ 極弱（哥倫比亞型）",
    shortDesc: "低鐵沉積熱液型祖母綠特徵",
    severity: "pass",
    applicableGems: ["emerald"],
  },
  {
    id: "uvvis_em_810_high",
    instrument: "UV-Vis-NIR",
    label: "UV-Vis 810 nm Fe²⁺ 強烈（尚比亞／巴西型）",
    shortDesc: "高鐵片岩型祖母綠特徵",
    severity: "pass",
    applicableGems: ["emerald"],
  },
  {
    id: "uvvis_jade_c_dye",
    instrument: "UV-Vis-NIR",
    label: "UV-Vis 630–670 nm 寬廣模糊染色帶（C 貨）",
    shortDesc: "缺天然 691/655/637 三銳線，確診染色",
    severity: "redflag",
    applicableGems: ["jadeite"],
  },
  {
    id: "uvvis_dia_irrad",
    instrument: "UV-Vis-NIR",
    label: "UV-Vis 檢出 594 nm 退火線或 741 nm GR1 異常",
    shortDesc: "人工輻照／退火改色鑽石警示",
    severity: "redflag",
    applicableGems: ["diamond"],
  },
  {
    id: "uvvis_sp_880",
    instrument: "UV-Vis-NIR",
    label: "UV-Vis 強 880 nm 帶（玄武岩型／非變質產地）",
    shortDesc: "區隔玄武岩產地與喀什米爾／斯里蘭卡／緬甸變質型",
    severity: "warn",
    applicableGems: ["sapphire"],
  },
  {
    id: "uvvis_paraiba_cu",
    instrument: "UV-Vis-NIR",
    label: "UV-Vis 見 700 nm ＆ 900 nm Cu²⁺ 雙吸收帶",
    shortDesc: "符合帕拉伊巴碧璽銅致色光譜定義",
    severity: "pass",
    applicableGems: ["tourmaline"],
  },
  {
    id: "uvvis_paraiba_no_cu",
    instrument: "UV-Vis-NIR",
    label: "UV-Vis 缺 700/900 nm Cu²⁺ 雙帶（僅鐵致色藍碧璽）",
    shortDesc: "不符帕拉伊巴光譜定義，禁止開立帕拉伊巴",
    severity: "redflag",
    applicableGems: ["tourmaline"],
  },
  {
    id: "uvvis_ruby_low_fe",
    instrument: "UV-Vis-NIR",
    label: "UV-Vis 低鐵平滑型（僅 405/555 Cr 雙帶＋694 銳線）",
    shortDesc: "支持緬甸大理岩型低鐵紅寶（須配合包體排火焰合成）",
    severity: "pass",
    applicableGems: ["ruby"],
  },
  {
    id: "uvvis_ruby_high_fe",
    instrument: "UV-Vis-NIR",
    label: "UV-Vis 明顯 Fe³⁺ 鐵峰（377/388/450 nm）＋ Cr 雙帶",
    shortDesc: "支持莫三比克／泰國等含鐵紅寶（排除無鐵合成）",
    severity: "pass",
    applicableGems: ["ruby"],
  },
  {
    id: "uvvis_pearl_natural",
    instrument: "UV-Vis-NIR",
    label: "UV-Vis 大溪地見 700 nm 吸收谷／金珠 330–460 平滑帶",
    shortDesc: "天然色大溪地黑珠／金南洋珠特徵",
    severity: "pass",
    applicableGems: ["pearl"],
  },
  {
    id: "uvvis_pearl_dyed",
    instrument: "UV-Vis-NIR",
    label: "UV-Vis 缺失 700 nm 谷或見異常人造染料峰",
    shortDesc: "確診人工染色珍珠",
    severity: "redflag",
    applicableGems: ["pearl"],
  },

  // --- PL 光致發光（延吉店專屬權威圖譜） ---
  {
    id: "pl_dia_natural_ok",
    instrument: "PL 光致發光",
    label: "PL 天然基準：僅 572.6 鑽石峰（無 737 SiV⁻、無異常 637≫575、無 Ni 883/884）",
    shortDesc: "532nm PL 排除 CVD 矽空位、HPHT 改色與 HPHT 鎳觸媒",
    severity: "pass",
    applicableGems: ["diamond"],
  },
  {
    id: "pl_dia_cvd_737",
    instrument: "PL 光致發光",
    label: "PL 檢出 736.6/736.9 nm SiV⁻ 雙峰（伴 596/597 nm）",
    shortDesc: "CVD 實驗室合成鑽石決定性鐵證（GIA / SSEF）",
    severity: "redflag",
    applicableGems: ["diamond"],
  },
  {
    id: "pl_dia_hpht_treated",
    instrument: "PL 光致發光",
    label: "PL 見 637 nm (NV⁻) ≫ 575 nm (NV⁰) 極窄峰 ＋ 503.2 nm H3",
    shortDesc: "Type IIa 鑽石經 HPHT 高溫高壓改色處理強烈警訊",
    severity: "redflag",
    applicableGems: ["diamond"],
  },
  {
    id: "pl_dia_hpht_syn_ni",
    instrument: "PL 光致發光",
    label: "PL 檢出 Ni 鎳相關 882.9 / 884.6 nm 雙線",
    shortDesc: "HPHT 實驗室合成金屬催化劑鐵證（GIA / SSEF）",
    severity: "redflag",
    applicableGems: ["diamond"],
  },
  {
    id: "pl_dia_irrad_gr1",
    instrument: "PL 光致發光",
    label: "PL 檢出強 741.2 nm GR1 ＋ 594 nm 退火線 ＋ 強 575/637 NV",
    shortDesc: "彩鑽人工輻照／退火改色明確光譜證據",
    severity: "redflag",
    applicableGems: ["diamond"],
  },
  {
    id: "pl_spinel_unheated",
    instrument: "PL 光致發光",
    label: "PL 極尖銳 685.5 nm Cr³⁺ 零聲子線（清晰風琴管 N-lines）",
    shortDesc: "天然未加熱尖晶石金標準（GIA / Lotus / SSEF）",
    severity: "pass",
    applicableGems: ["spinel"],
  },
  {
    id: "pl_spinel_heated_syn",
    instrument: "PL 光致發光",
    label: "PL 主峰展寬並紅移至 ~687–688 nm（風琴管糊併）",
    shortDesc: "Mg/Al 陽離子無序化，確診尖晶石熱處理或火焰合成",
    severity: "redflag",
    applicableGems: ["spinel", "ruby"],
  },
  {
    id: "pl_ruby_natural_rline",
    instrument: "PL 光致發光",
    label: "PL 見剛玉 Cr³⁺ R-Line 銳雙線（692.8 / 694.2 nm）",
    shortDesc: "確認剛玉晶格（排除紅尖晶 685.5 nm；發光強弱對照含鐵量）",
    severity: "pass",
    applicableGems: ["ruby", "sapphire"],
  },
  {
    id: "pl_emerald_cr",
    instrument: "PL 光致發光",
    label: "PL 見祖母綠 Cr³⁺ 雙線（680.6 / 683.6 nm ＋ 寬聲子帶）",
    shortDesc: "確認含鉻綠柱石晶格特徵（低鐵強發光 vs 高鐵淬滅）",
    severity: "pass",
    applicableGems: ["emerald"],
  },
  {
    id: "pl_alexandrite_cr",
    instrument: "PL 光致發光",
    label: "PL 見金綠寶石 Cr³⁺ 雙線（678.5 / 680.4 nm，非 694 剛玉）",
    shortDesc: "秒殺變色合成剛玉（692.8/694.2 nm），確認金綠寶石",
    severity: "pass",
    applicableGems: ["alexandrite"],
  },
  {
    id: "pl_jade_natural_cr",
    instrument: "PL 光致發光",
    label: "PL 見天然含鉻翡翠 691.5 / 694 nm 峰（無染料爆表寬斜坡）",
    shortDesc: "排除有機染色超強無結構螢光背底",
    severity: "pass",
    applicableGems: ["jadeite"],
  },

  // --- ID100（吉林／台中店鑽石篩檢儀） ---
  {
    id: "id100_pass",
    instrument: "ID100",
    label: "ID100 顯示 PASS（天然 Type Ia 鑽石）",
    shortDesc: "具天然 N3 螢光光譜特徵（仍須顯微排裂隙充填／雷射孔）",
    severity: "pass",
    applicableGems: ["diamond"],
  },
  {
    id: "id100_refer",
    instrument: "ID100",
    label: "ID100 顯示 REFER（高危！須轉送延吉店補測 GLIS＋PL）",
    shortDesc: "可能為 CVD/HPHT 合成、HPHT 改色 Type IIa 或仿品，門市禁放行",
    severity: "redflag",
    applicableGems: ["diamond"],
  },

  // --- UV 燈 365/254nm（吉林／台中店替代 GLIS / 螢光排查） ---
  {
    id: "uv_natural_ok",
    instrument: "UV 燈",
    label: "UV 燈 (365/254nm) 螢光自然、無白堊霧光、無持續磷光、無注膠亮網",
    shortDesc: "長短波紫外未見異常合成／高溫燒／注膠特徵",
    severity: "pass",
    applicableGems: ["all"],
  },
  {
    id: "uv_syn_phosphor",
    instrument: "UV 燈",
    label: "UV 燈見持續藍綠／黃綠磷光或強橘紅 NV 螢光",
    shortDesc: "高度警覺 HPHT/CVD 合成鑽石或改色處理，須送延吉店複檢",
    severity: "redflag",
    applicableGems: ["diamond"],
  },
  {
    id: "uv_chalky_heat",
    instrument: "UV 燈",
    label: "短波 254nm UV 燈見「白堊狀藍白／青白螢光」",
    shortDesc: "藍寶石高溫熱處理強烈現場證據（替代 GLIS）",
    severity: "redflag",
    applicableGems: ["sapphire", "ruby"],
  },
  {
    id: "uv_resin_glow",
    instrument: "UV 燈",
    label: "長波 365nm UV 燈見裂隙亮藍白／黃白螢光網絡",
    shortDesc: "翡翠 B 貨灌膠、祖母綠／紅寶／碧璽裂隙注膠佐證",
    severity: "redflag",
    applicableGems: ["emerald", "jadeite", "ruby", "tourmaline", "sapphire"],
  },
  {
    id: "uv_ruby_syn_bright",
    instrument: "UV 燈",
    label: "254nm 短波 UV 見刺眼超強紅螢光（且極淨無包體）",
    shortDesc: "高度警戒火焰法合成紅寶／助熔劑合成祖母綠",
    severity: "warn",
    applicableGems: ["ruby", "emerald"],
  },
  {
    id: "uv_pearl_tahiti_ok",
    instrument: "UV 燈",
    label: "365nm UV 燈見大溪地黑珠特徵暗紅／棕紅螢光（天然未漂白）",
    shortDesc: "紫質天然色素特徵，支持天然色珍珠",
    severity: "pass",
    applicableGems: ["pearl"],
  },
  {
    id: "uv_pearl_dyed_inert",
    instrument: "UV 燈",
    label: "365nm UV 燈見死黑惰性／異常灰綠光，或刺眼亮藍白增白光",
    shortDesc: "大溪地黑珠染色或白珠強螢光增白漂白警訊",
    severity: "redflag",
    applicableGems: ["pearl"],
  },

  // --- CCF 查爾斯濾色鏡（吉林／台中店光學輔篩） ---
  {
    id: "ccf_natural_ok",
    instrument: "CCF 濾色鏡",
    label: "CCF 濾色鏡反應符合天然常態（無異常仿品／染色亮紅）",
    shortDesc: "與該品項天然致色表現吻合",
    severity: "pass",
    applicableGems: ["all"],
  },
  {
    id: "ccf_red_alert",
    instrument: "CCF 濾色鏡",
    label: "CCF 濾色鏡呈現刺眼鮮紅／亮粉紅反應（異常警訊！）",
    shortDesc: "藍寶防鈷藍合成尖晶／玻璃；翡翠防 C 貨染色；祖母綠防合成須再驗 FTIR",
    severity: "redflag",
    applicableGems: ["sapphire", "jadeite", "spinel", "emerald"],
  },
  {
    id: "ccf_no_red_simulant",
    instrument: "CCF 濾色鏡",
    label: "CCF 濾色鏡全暗無紅反應（紅寶／亞歷山大須防仿品！）",
    shortDesc: "缺乏含鉻紅反應，須以 FTIR 反射與 EDXRF 排除石榴石／紅玻璃",
    severity: "warn",
    applicableGems: ["ruby", "alexandrite", "emerald"],
  },
];

/**
 * 每個 SOP 關卡的快選儀器證據對照（含延吉店專屬 PL 關卡 ＋ 吉林／台中店 ID100 / UV燈 / CCF 替代關卡）
 */
export const SOP_STEP_QUICK_SIGNALS: Record<string, string[]> = {
  "dc-1": ["ftir_dia_ia", "ftir_dia_iia", "ftir_dia_3123"],
  "dc-2": ["glis_natural_ok", "glis_hpht_cross", "glis_cvd_layer"],
  "dc-3": ["pl_dia_natural_ok", "pl_dia_cvd_737", "pl_dia_hpht_treated", "pl_dia_hpht_syn_ni"],
  "dc-4": ["raman_natural_ok", "raman_dia_737_hpht"],
  "dc-5": ["uvvis_natural_ok", "uvvis_dia_irrad"],
  "dc-6": ["edxrf_pb"],
  "br-dc-id100": ["id100_pass", "id100_refer"],
  "br-dc-uv": ["uv_natural_ok", "uv_syn_phosphor"],

  "df-1": ["ftir_dia_ia", "ftir_dia_iia", "ftir_dia_irrad", "ftir_dia_3123"],
  "df-2": ["glis_natural_ok", "glis_hpht_cross", "glis_cvd_layer"],
  "df-pl": ["pl_dia_natural_ok", "pl_dia_irrad_gr1", "pl_dia_hpht_treated", "pl_dia_cvd_737", "pl_dia_hpht_syn_ni"],
  "df-3": ["uvvis_natural_ok", "uvvis_dia_irrad"],
  "br-df-id100": ["id100_pass", "id100_refer"],
  "br-df-uv": ["uv_natural_ok", "uv_syn_phosphor"],

  "rb-1": ["ftir_cor_unheated", "ftir_cor_3309", "ftir_leadglass", "ftir_flat_dry"],
  "rb-2": ["edxrf_low_fe_high_v", "edxrf_high_fe", "edxrf_pb", "edxrf_low_ga_syn"],
  "rb-3": ["raman_natural_ok", "raman_resin_1608"],
  "rb-pl": ["pl_ruby_natural_rline", "pl_spinel_heated_syn"],
  "rb-4": ["uvvis_ruby_low_fe", "uvvis_ruby_high_fe"],
  "br-rb-uv": ["uv_natural_ok", "uv_resin_glow", "uv_ruby_syn_bright"],
  "br-rb-ccf": ["ccf_natural_ok", "ccf_no_red_simulant"],

  "sp-1": ["ftir_cor_unheated", "ftir_cor_3309", "ftir_cor_hpht", "ftir_flat_dry"],
  "sp-2": ["glis_natural_ok", "glis_chalky"],
  "sp-3": ["uvvis_natural_ok", "uvvis_sp_880"],
  "sp-4": ["edxrf_low_fe_high_v", "edxrf_high_fe", "edxrf_low_ga_syn"],
  "br-sp-uv": ["uv_natural_ok", "uv_chalky_heat"],
  "br-sp-ccf": ["ccf_natural_ok", "ccf_red_alert"],

  "em-1": ["ftir_em_natural_water", "ftir_em_cedar_oil", "ftir_resin_oil", "ftir_flat_dry", "ftir_em_hydro"],
  "em-2": ["raman_natural_ok", "raman_resin_1608", "pl_emerald_cr"],
  "em-3": ["glis_natural_ok", "glis_resin_glow"],
  "em-4": ["uvvis_em_810_low", "uvvis_em_810_high", "edxrf_syn_metal"],
  "br-em-uv": ["uv_natural_ok", "uv_resin_glow", "uv_ruby_syn_bright"],
  "br-em-edxrf": ["edxrf_low_fe_high_v", "edxrf_high_fe", "edxrf_syn_metal"],
  "br-em-ccf": ["ccf_natural_ok", "ccf_no_red_simulant"],

  "jd-1": ["raman_natural_ok", "raman_jade_simulant", "pl_jade_natural_cr"],
  "jd-2": ["ftir_jad_a", "ftir_resin_oil"],
  "jd-3": ["uvvis_natural_ok", "uvvis_jade_c_dye"],
  "jd-4": ["glis_natural_ok", "glis_resin_glow"],
  "br-jd-uv": ["uv_natural_ok", "uv_resin_glow"],
  "br-jd-ccf": ["ccf_natural_ok", "ccf_red_alert"],

  "sn-1": ["raman_natural_ok", "raman_spinel_broad"],
  "sn-pl": ["pl_spinel_unheated", "pl_spinel_heated_syn"],
  "sn-2": ["ftir_cor_unheated", "ftir_resin_oil"],
  "sn-3": ["edxrf_low_fe_high_v", "edxrf_low_ga_syn", "edxrf_pb"],
  "br-sn-uv-ccf": ["ccf_natural_ok", "ccf_red_alert", "uv_chalky_heat"],

  "pb-1": ["ftir_tou_bo3", "ftir_apatite_fake", "ftir_resin_oil"],
  "pb-2": ["edxrf_cu_mn", "edxrf_no_cu_tourm"],
  "pb-3": ["uvvis_paraiba_cu", "uvvis_paraiba_no_cu"],
  "pb-4": ["raman_natural_ok", "raman_resin_1608"],
  "br-pb-uv": ["uv_natural_ok", "uv_resin_glow"],

  "ax-1": ["raman_natural_ok", "pl_alexandrite_cr", "raman_alx_corundum_fake"],
  "ax-2": ["ftir_alx_natural", "ftir_flat_dry"],
  "ax-3": ["edxrf_low_fe_high_v", "edxrf_syn_metal"],
  "br-ax-ccf": ["ccf_natural_ok", "ccf_no_red_simulant"],

  "pl-1": ["ftir_pearl_natural", "ftir_pearl_coated"],
  "pl-2": ["edxrf_pearl_saltwater", "edxrf_pearl_fresh_ag"],
  "pl-3": ["uvvis_pearl_natural", "uvvis_pearl_dyed"],
  "pl-4": ["raman_natural_ok", "raman_coral_dyed"],
  "br-pl-uv": ["uv_pearl_tahiti_ok", "uv_pearl_dyed_inert"],
};

/**
 * 對應 FTIR 98 張圖庫代碼 → 自動回寫的儀器證據 ID（當鑑定師在儀器關卡完成光譜自動比對時一鍵帶入！）
 */
export function inferEvidenceIdsFromFtirCode(code: string): string[] {
  const c = code.toUpperCase();
  if (c === "COR-T01" || c === "COR-T02" || c === "COR-T03" || c === "COR-T04") return ["ftir_cor_unheated"];
  if (c === "COR-T05") return ["ftir_cor_3309"];
  if (c === "COR-T06" || c === "COR-T07") return ["ftir_cor_hpht"];
  if (c === "COR-T08") return ["ftir_leadglass"];
  if (c === "COR-T09") return ["ftir_resin_oil"];
  if (c === "COR-T10") return ["ftir_flat_dry"];
  if (c === "DIA-T01" || c === "DIA-T02" || c === "DIA-T03") return ["ftir_dia_ia"];
  if (c === "DIA-T05" || c === "DIA-T08") return ["ftir_dia_iia"];
  if (c === "DIA-T09") return ["ftir_dia_irrad"];
  if (c === "DIA-T10") return ["ftir_dia_3123"];
  if (c === "EME-T01" || c === "EME-T02") return ["ftir_em_natural_water"];
  if (c === "EME-T03") return ["ftir_em_cedar_oil"];
  if (c === "EME-T04" || c === "EME-T05") return ["ftir_resin_oil"];
  if (c === "EME-T06") return ["ftir_flat_dry"];
  if (c === "EME-T07") return ["ftir_em_hydro"];
  if (c === "JAD-T01" || c === "JAD-T02") return ["ftir_jad_a"];
  if (c === "JAD-T03" || c === "JAD-T04" || c === "JAD-T05" || c === "JAD-R03") return ["ftir_resin_oil"];
  if (c === "ALX-T01") return ["ftir_alx_natural"];
  if (c === "ALX-T02") return ["ftir_flat_dry"];
  if (c === "TOU-R01") return ["ftir_tou_bo3"];
  if (c === "APA-R01") return ["ftir_apatite_fake"];
  if (c === "PRL-R01") return ["ftir_pearl_natural"];
  if (c === "PRL-R02") return ["ftir_pearl_coated"];
  return [];
}

/** 肉眼快速補充線索（協助在顯微照片反光或失焦時精準微調排序） */
export const MANUAL_OBSERVATION_HINTS = [
  { id: "hint_silk", label: "看到 60°/120° 交織絲狀針" },
  { id: "hint_snowball", label: "看到雪球白化爆裂／斷絲" },
  { id: "hint_flash", label: "看到藍紫／橘黃閃光或圓氣泡" },
  { id: "hint_rim", label: "浸液見腰圍橘黃擴散圈" },
  { id: "hint_3phase", label: "看到鋸齒三相包體（鹽晶＋氣泡）" },
  { id: "hint_mica", label: "看到棕黑雲母片／長柱角閃石" },
  { id: "hint_curved", label: "看到弧形／人字形紋或釘狀包體" },
  { id: "hint_web", label: "看到酸蝕蜘蛛網／染色絲網／蕾絲面紗" },
  { id: "hint_metal", label: "看到金屬反光片（銅／鉑／鐵鎳）" },
  { id: "hint_octa_horse", label: "看到八面體負晶或金色馬尾絲" },
];

/** RGB (0-255) 轉 HSV (h: 0-360, s: 0-1, v: 0-1) */
function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 1e-5) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }
  const s = max <= 1e-5 ? 0 : d / max;
  return [h, s, max];
}

/**
 * 純本機免 API Key 顯微包裹體影像特徵抽取引擎（Canvas 像素色彩＋Sobel 梯度方向分析）
 * 在一般筆電與手機瀏覽器僅需 ~25ms，零雲端依賴、照片絕不外傳！
 */
export function extractInclusionImageFeatures(
  img: HTMLImageElement | HTMLCanvasElement
): InclusionImageFeatures {
  const W = 240;
  const H = 180;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return {
      lightingGuess: "darkfield",
      lightingLabel: "暗場照明",
      dominantHue: "colorless",
      dominantHueLabel: "中性／無色",
      avgLuma: 60,
      electricFlashPct: 0,
      whiteSnowballPct: 0,
      milkyHazeScore: 0,
      triAxisSilkScore: 0,
      parallelLineScore: 0,
      webNetworkScore: 0,
      immersionOrangeRimScore: 0,
      yellowGreenMineralPct: 0,
      brownDarkPlatePct: 0,
      copperGoldGlintPct: 0,
      darkCoreVioletPct: 0,
      summaryTags: ["圖片載入完成"],
    };
  }

  ctx.drawImage(img, 0, 0, W, H);
  const data = ctx.getImageData(0, 0, W, H).data;
  const total = W * H;

  const gray = new Float32Array(total);
  let lumaSum = 0;
  let borderLumaSum = 0;
  let borderCount = 0;
  let centerOrangeCount = 0;
  let centerRingCount = 0;

  let blueVioletFlashPx = 0;
  let vividOrangeFlashPx = 0;
  let whiteBrightPx = 0;
  let milkyLightPx = 0;
  let yellowGreenPx = 0;
  let brownPlatePx = 0;
  let copperGoldPx = 0;
  let darkVioletCorePx = 0;

  // 主體寶石色調投票
  const hueVotes = {
    red: 0,
    blue: 0,
    green: 0,
    yellow_orange: 0,
    purple_cyan: 0,
    colorless: 0,
  };

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      gray[idx] = luma;
      lumaSum += luma;

      const isBorder = x < 16 || x >= W - 16 || y < 14 || y >= H - 14;
      if (isBorder) {
        borderLumaSum += luma;
        borderCount++;
      }

      const [h, s, v] = rgbToHsv(r, g, b);

      // 主體寶石色調統計（略過極黑極白反光）
      if (s < 0.16 || v < 0.12) {
        hueVotes.colorless++;
      } else if (h >= 330 || h < 20) {
        hueVotes.red++;
      } else if (h >= 20 && h < 58) {
        hueVotes.yellow_orange++;
      } else if (h >= 82 && h < 168) {
        hueVotes.green++;
      } else if (h >= 200 && h < 262) {
        hueVotes.blue++;
      } else {
        hueVotes.purple_cyan++;
      }

      // 1. 電光藍紫 / 鮮橘閃光（鉛玻璃充填或鑽石裂隙充填）
      if (s > 0.52 && v > 0.42) {
        if (h >= 210 && h <= 295) blueVioletFlashPx++;
        if (h >= 16 && h <= 42) vividOrangeFlashPx++;
      }

      // 2. 高亮白核（雪球爆裂白點）與 柔和乳霧（喀什米爾／孟蘇）
      if (v > 0.84 && s < 0.18) whiteBrightPx++;
      if (v > 0.46 && v <= 0.84 && s < 0.28) milkyLightPx++;

      // 3. 黃綠色礦物（莫三比克角閃石／翠榴石）
      if (h >= 62 && h <= 112 && s > 0.28 && v > 0.35) yellowGreenPx++;

      // 4. 棕黑色雲母薄片（尚比亞）
      if (h >= 12 && h <= 45 && s > 0.25 && v > 0.08 && v < 0.42) brownPlatePx++;

      // 5. 金色 / 紅銅高光（馬尾絲 / 自然銅 / 金紅石斜射）
      if (h >= 22 && h <= 56 && s > 0.4 && v > 0.52) copperGoldPx++;

      // 6. 深藍紫核心（孟蘇六方核心）
      const nx = (x - W / 2) / (W / 2);
      const ny = (y - H / 2) / (H / 2);
      const dist = Math.sqrt(nx * nx + ny * ny);
      if (dist < 0.55 && h >= 220 && h <= 290 && v < 0.42 && s > 0.22) {
        darkVioletCorePx++;
      }

      // 7. 浸液白底環形橘黃色帶（鈹擴散）
      if (dist > 0.28 && dist < 0.72) {
        centerRingCount++;
        if (h >= 14 && h <= 54 && s > 0.42 && v > 0.5) {
          centerOrangeCount++;
        }
      }
    }
  }

  const avgLuma = lumaSum / total;
  const borderLuma = borderCount > 0 ? borderLumaSum / borderCount : avgLuma;

  let lightingGuess: LightingGuess = "darkfield";
  let lightingLabel = "暗場照明（深底）";
  if (borderLuma >= 195 && avgLuma >= 145) {
    lightingGuess = "immersion";
    lightingLabel = "浸液／漫射白底光";
  } else if (avgLuma >= 115) {
    lightingGuess = "brightfield";
    lightingLabel = "明場透射／頂部反射光";
  }

  // 主體色調推估（若彩色像素 > 18% 取最大彩色，否則中性無色）
  const colorTotal =
    hueVotes.red +
    hueVotes.blue +
    hueVotes.green +
    hueVotes.yellow_orange +
    hueVotes.purple_cyan;
  let dominantHue: DominantHueGuess = "colorless";
  if (colorTotal / total > 0.16) {
    const entries: Array<[DominantHueGuess, number]> = [
      ["red", hueVotes.red],
      ["blue", hueVotes.blue],
      ["green", hueVotes.green],
      ["yellow_orange", hueVotes.yellow_orange],
      ["purple_cyan", hueVotes.purple_cyan],
    ];
    entries.sort((a, b) => b[1] - a[1]);
    dominantHue = entries[0][0];
  }
  const hueLabelMap: Record<DominantHueGuess, string> = {
    red: "紅／粉紅系（紅寶／尖晶）",
    blue: "藍系（藍寶／坦桑）",
    green: "綠系（祖母綠／翡翠／翠榴石）",
    yellow_orange: "黃／橘系（帕帕拉夏／黃寶）",
    purple_cyan: "青藍／紫系（帕拉伊巴／亞歷山大）",
    colorless: "無色／灰黑系（鑽石／暗場中性）",
  };

  // === Sobel 梯度與 12-bin 方向直方圖（每 bin 15°，共 0°..180°） ===
  const orientBins = new Float32Array(12);
  let strongEdgeCount = 0;
  let totalGradMag = 0;
  for (let y = 2; y < H - 2; y++) {
    for (let x = 2; x < W - 2; x++) {
      const gx =
        -gray[(y - 1) * W + (x - 1)] +
        gray[(y - 1) * W + (x + 1)] -
        2 * gray[y * W + (x - 1)] +
        2 * gray[y * W + (x + 1)] -
        gray[(y + 1) * W + (x - 1)] +
        gray[(y + 1) * W + (x + 1)];
      const gy =
        -gray[(y - 1) * W + (x - 1)] -
        2 * gray[(y - 1) * W + x] -
        gray[(y - 1) * W + (x + 1)] +
        gray[(y + 1) * W + (x - 1)] +
        2 * gray[(y + 1) * W + x] +
        gray[(y + 1) * W + (x + 1)];
      const mag = Math.sqrt(gx * gx + gy * gy);
      if (mag > 42) {
        strongEdgeCount++;
        totalGradMag += mag;
        let deg = (Math.atan2(gy, gx) * 180) / Math.PI;
        if (deg < 0) deg += 180;
        const bin = Math.min(11, Math.floor(deg / 15));
        orientBins[bin] += mag;
      }
    }
  }

  const edgeDensity = strongEdgeCount / total; // 0..1

  // 計算「單軸平行條紋分數」（最高 bin 與鄰近 bin 佔總梯度比例）
  let maxSinglePair = 0;
  for (let b = 0; b < 12; b++) {
    const pair = orientBins[b] + orientBins[(b + 1) % 12];
    if (pair > maxSinglePair) maxSinglePair = pair;
  }
  const parallelRatio = totalGradMag > 0 ? maxSinglePair / totalGradMag : 0;
  const parallelLineScore = Math.min(
    100,
    Math.round(Math.max(0, (parallelRatio - 0.26) * 210) * Math.min(1.2, edgeDensity * 8))
  );

  // 計算「60° 三軸交織金紅石絲分數」（取 b, b+4, b+8 三組相隔 60° 之平衡能量）
  let bestTriScore = 0;
  if (totalGradMag > 0) {
    for (let b = 0; b < 4; b++) {
      const e1 = orientBins[b] / totalGradMag;
      const e2 = orientBins[b + 4] / totalGradMag;
      const e3 = orientBins[b + 8] / totalGradMag;
      const minE = Math.min(e1, e2, e3);
      const sumE = e1 + e2 + e3;
      const tri = minE * 3 * 0.6 + sumE * 0.4;
      if (tri > bestTriScore) bestTriScore = tri;
    }
  }
  const triAxisSilkScore = Math.min(
    100,
    Math.round(bestTriScore * 165 * Math.min(1.25, edgeDensity * 7.5))
  );

  // 計算「多向細密網狀結構分數」（高邊緣密度且方向均勻分散，無單一方向壟斷）
  let entropy = 0;
  if (totalGradMag > 0) {
    for (let b = 0; b < 12; b++) {
      const p = orientBins[b] / totalGradMag;
      if (p > 1e-6) entropy -= p * Math.log2(p);
    }
  }
  const normEntropy = entropy / Math.log2(12); // 0..1
  const webNetworkScore = Math.min(
    100,
    Math.round(normEntropy * edgeDensity * 360)
  );

  // 藍紫＋橘黃閃光（雙色並存更加分，或深底中出現顯著藍紫閃光）
  const bvPct = (blueVioletFlashPx / total) * 100;
  const orPct = (vividOrangeFlashPx / total) * 100;
  const flashBonus =
    dominantHue === "blue"
      ? orPct * 4.5 + (bvPct > 12 && orPct > 1.5 ? 28 : 0)
      : bvPct * 3.8 + orPct * 3.2 + (bvPct > 1.5 && orPct > 1.2 ? 32 : 0);
  const electricFlashPct = Math.min(100, Math.round(flashBonus));

  // 雪球白化點（暗場或中暗背景下出現局部 0.6%~18% 鮮亮白點；排除整張白底）
  const whitePctRaw = (whiteBrightPx / total) * 100;
  const whiteSnowballPct =
    lightingGuess === "immersion"
      ? 0
      : Math.min(
          100,
          whitePctRaw > 0.4 && whitePctRaw < 24
            ? Math.round(whitePctRaw * 7.5)
            : whitePctRaw >= 24
            ? 25
            : 0
        );

  const milkyHazeScore = Math.min(
    100,
    lightingGuess === "immersion"
      ? 10
      : Math.round(((milkyLightPx / total) * 100) * 1.9 * (1 - Math.min(0.65, edgeDensity * 2)))
  );

  const immersionOrangeRimScore =
    borderLuma >= 180
      ? Math.min(100, Math.round(((centerOrangeCount / Math.max(1, centerRingCount)) * 100) * 2.4))
      : 0;

  const yellowGreenMineralPct = Math.min(100, Math.round(((yellowGreenPx / total) * 100) * 5.2));
  const brownDarkPlatePct = Math.min(100, Math.round(((brownPlatePx / total) * 100) * 4.2));
  const copperGoldGlintPct = Math.min(100, Math.round(((copperGoldPx / total) * 100) * 4.6));
  const darkCoreVioletPct = Math.min(100, Math.round(((darkVioletCorePx / (total * 0.3)) * 100) * 2.5));

  // 組合人類一眼看懂的偵測摘要
  const summaryTags: string[] = [lightingLabel, `畫面主色：${hueLabelMap[dominantHue]}`];
  if (electricFlashPct >= 25) summaryTags.push(`檢出高飽和藍紫/橘閃光訊號 (${electricFlashPct})`);
  if (immersionOrangeRimScore >= 25) summaryTags.push(`浸液白底＋橘黃外圈擴散色帶 (${immersionOrangeRimScore})`);
  if (triAxisSilkScore >= 32) summaryTags.push(`檢出多向 60°/120° 交織絲狀紋理 (${triAxisSilkScore})`);
  if (parallelLineScore >= 32) summaryTags.push(`檢出明顯平行/弧形條紋 (${parallelLineScore})`);
  if (webNetworkScore >= 35) summaryTags.push(`檢出細密網狀裂隙/晶界紋理 (${webNetworkScore})`);
  if (whiteSnowballPct >= 22) summaryTags.push(`暗場局部高亮白化核 (${whiteSnowballPct})`);
  if (milkyHazeScore >= 35) summaryTags.push(`柔和乳白散射雲霧 (${milkyHazeScore})`);
  if (yellowGreenMineralPct >= 18) summaryTags.push("檢出黃綠色包體色域");
  if (brownDarkPlatePct >= 18) summaryTags.push("檢出棕黑片狀包體色域");
  if (copperGoldGlintPct >= 22) summaryTags.push("檢出金色/紅銅反光線索");
  if (darkCoreVioletPct >= 20) summaryTags.push("中心見深紫藍暗核");

  return {
    lightingGuess,
    lightingLabel,
    dominantHue,
    dominantHueLabel: hueLabelMap[dominantHue],
    avgLuma: Math.round(avgLuma),
    electricFlashPct,
    whiteSnowballPct,
    milkyHazeScore,
    triAxisSilkScore,
    parallelLineScore,
    webNetworkScore,
    immersionOrangeRimScore,
    yellowGreenMineralPct,
    brownDarkPlatePct,
    copperGoldGlintPct,
    darkCoreVioletPct,
    summaryTags,
  };
}

interface OpticalRuleProfile {
  /** 期望的圖片主色調（有助在未鎖定寶石時優先配對） */
  preferredHues: DominantHueGuess[];
  /** 關聯光學影像特徵加權計算 */
  scoreImage: (f: InclusionImageFeatures) => { pts: number; reasons: string[] };
  /** 肉眼快速補充提示命中 ID */
  manualHintIds: string[];
  /** 前段精密儀器「強烈支持」此選項的證據 ID */
  supportingSignals: string[];
  /** 前段精密儀器「明確矛盾」此選項的證據 ID（會觸發防漏衝突警訊！） */
  contradictingSignals: string[];
  /** 若想 100% 鎖定此候選，下一步最建議確認的儀器 */
  nextCheckHint: string;
}

const INCLUSION_PROFILES: Record<string, OpticalRuleProfile> = {
  "inc-rb-mogok-silk": {
    preferredHues: ["red"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.triAxisSilkScore >= 24) {
        pts += Math.min(34, f.triAxisSilkScore * 0.55);
        reasons.push(`偵測到 60°/120° 交織絲狀線性特徵 (${f.triAxisSilkScore})`);
      }
      if (f.dominantHue === "red") {
        pts += 14;
        reasons.push("紅寶石主色調暗場/斜光吻合");
      }
      if (f.copperGoldGlintPct >= 10) {
        pts += 10;
        reasons.push("金紅石絲斜射金光特徵");
      }
      if (f.electricFlashPct >= 45) pts -= 14;
      return { pts, reasons };
    },
    manualHintIds: ["hint_silk"],
    supportingSignals: ["ftir_cor_unheated", "edxrf_low_fe_high_v", "glis_natural_ok", "raman_natural_ok"],
    contradictingSignals: ["ftir_cor_3309", "ftir_leadglass", "edxrf_pb", "edxrf_low_ga_syn", "edxrf_high_fe"],
    nextCheckHint: "以 FTIR 確認高嶺石/水鋁石無燒峰 ＋ EDXRF 驗證低 Fe 高 V。",
  },
  "inc-rb-monghsu": {
    preferredHues: ["red", "purple_cyan"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.darkCoreVioletPct >= 14) {
        pts += Math.min(34, f.darkCoreVioletPct * 0.7);
        reasons.push(`中心偵測到暗紫藍色核心色帶 (${f.darkCoreVioletPct})`);
      }
      if (f.milkyHazeScore >= 22) {
        pts += 14;
        reasons.push("伴隨霧狀白雲帶");
      }
      if (f.dominantHue === "red") pts += 10;
      return { pts, reasons };
    },
    manualHintIds: ["hint_snowball", "hint_web"],
    supportingSignals: ["edxrf_low_fe_high_v", "ftir_cor_3309"],
    contradictingSignals: ["edxrf_low_ga_syn"],
    nextCheckHint: "檢查裂隙有無白色助熔劑殘留，並用 EDXRF 排除 Pb/Bi。",
  },
  "inc-rb-mozambique": {
    preferredHues: ["red"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.yellowGreenMineralPct >= 8) {
        pts += Math.min(34, f.yellowGreenMineralPct * 0.9);
        reasons.push("檢出黃綠色角閃石長柱色域");
      }
      if (f.dominantHue === "red") {
        pts += 12;
        reasons.push("紅寶暗場背景相符");
      }
      if (f.copperGoldGlintPct >= 10) {
        pts += 10;
        reasons.push("反光片狀金紅石高光");
      }
      return { pts, reasons };
    },
    manualHintIds: ["hint_mica", "hint_silk"],
    supportingSignals: ["edxrf_high_fe", "ftir_cor_unheated", "raman_natural_ok"],
    contradictingSignals: ["edxrf_low_ga_syn", "ftir_leadglass", "edxrf_pb"],
    nextCheckHint: "高度警覺莫三比克低溫燒！必查 FTIR 3309+3232 與 80x 查角閃石有無白化邊。",
  },
  "inc-rb-heated": {
    preferredHues: ["red", "blue", "colorless"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.whiteSnowballPct >= 18) {
        pts += Math.min(38, f.whiteSnowballPct * 0.65);
        reasons.push(`暗場檢出雪球狀高亮白化核 (${f.whiteSnowballPct})`);
      }
      if (f.lightingGuess === "darkfield") {
        pts += 10;
        reasons.push("暗場觀察條件適合辨識白化暈圈");
      }
      if (f.triAxisSilkScore >= 15 && f.triAxisSilkScore <= 55) {
        pts += 8;
        reasons.push("局部虛線狀／中斷絲紋訊號");
      }
      return { pts, reasons };
    },
    manualHintIds: ["hint_snowball"],
    supportingSignals: ["ftir_cor_3309", "ftir_cor_hpht", "glis_chalky", "ftir_flat_dry"],
    contradictingSignals: ["ftir_cor_unheated"],
    nextCheckHint: "核對 FTIR 3309/3232/3185 系列與 GLIS 是否有白堊藍白螢光。",
  },
  "inc-rb-leadglass": {
    preferredHues: ["red", "purple_cyan"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.electricFlashPct >= 18) {
        pts += Math.min(44, f.electricFlashPct * 0.72);
        reasons.push(`檢出顯著電光藍紫／橘黃閃光色域 (${f.electricFlashPct})`);
      }
      if (f.dominantHue === "red" || f.dominantHue === "purple_cyan") {
        pts += 10;
        reasons.push("符合紅寶石裂隙充填視覺背景");
      }
      return { pts, reasons };
    },
    manualHintIds: ["hint_flash"],
    supportingSignals: ["ftir_leadglass", "edxrf_pb"],
    contradictingSignals: ["ftir_cor_unheated"],
    nextCheckHint: "立即做 EDXRF 確認 Pb（鉛）峰 ＋ FTIR 確認 3500/2600/2250 鉛玻璃寬帶！",
  },
  "inc-rb-flame-fusion": {
    preferredHues: ["red", "blue"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.parallelLineScore >= 24) {
        pts += Math.min(36, f.parallelLineScore * 0.6);
        reasons.push(`檢出規則平行／弧形生長條紋 (${f.parallelLineScore})`);
      }
      if (f.whiteSnowballPct >= 10 && f.whiteSnowballPct <= 45) {
        pts += 10;
        reasons.push("高對比孤立亮點（須確認是否為圓氣泡）");
      }
      return { pts, reasons };
    },
    manualHintIds: ["hint_curved", "hint_flash"],
    supportingSignals: ["edxrf_low_ga_syn", "ftir_flat_dry"],
    contradictingSignals: ["ftir_cor_unheated"],
    nextCheckHint: "用 EDXRF 核查 Ga 是否極低（<10 ppm），並在浸液下確認弧形色帶！",
  },

  "inc-sp-kashmir": {
    preferredHues: ["blue"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.dominantHue === "blue") {
        pts += 16;
        reasons.push("藍色寶石基調吻合");
      }
      if (f.milkyHazeScore >= 24) {
        pts += Math.min(34, f.milkyHazeScore * 0.55);
        reasons.push(`檢出柔和天鵝絨乳白散射雲霧 (${f.milkyHazeScore})`);
      }
      if (f.whiteSnowballPct >= 12) {
        pts += 8;
        reasons.push("伴隨細微雪花白點群");
      }
      return { pts, reasons };
    },
    manualHintIds: ["hint_silk", "hint_snowball"],
    supportingSignals: ["ftir_cor_unheated", "edxrf_low_fe_high_v", "glis_natural_ok"],
    contradictingSignals: ["glis_chalky", "ftir_cor_hpht", "edxrf_low_ga_syn"],
    nextCheckHint: "必須搭配拉曼驗證帕爾加石／電氣石微晶，並嚴防馬達加斯加類喀什米爾混充。",
  },
  "inc-sp-burma": {
    preferredHues: ["blue"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.dominantHue === "blue") {
        pts += 15;
        reasons.push("深藍寶石暗場基調相符");
      }
      if (f.triAxisSilkScore >= 24) {
        pts += Math.min(34, f.triAxisSilkScore * 0.55);
        reasons.push(`檢出密集 60°/120° 交叉短金紅石絲 (${f.triAxisSilkScore})`);
      }
      return { pts, reasons };
    },
    manualHintIds: ["hint_silk"],
    supportingSignals: ["ftir_cor_unheated", "edxrf_low_fe_high_v", "glis_natural_ok"],
    contradictingSignals: ["glis_chalky", "ftir_cor_hpht", "edxrf_low_ga_syn"],
    nextCheckHint: "以 FTIR 確認 3161/水鋁石無燒特徵，GLIS 排除白堊螢光。",
  },
  "inc-sp-srilanka": {
    preferredHues: ["blue", "yellow_orange"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.dominantHue === "blue") pts += 14;
      if (f.triAxisSilkScore >= 18 || f.parallelLineScore >= 22) {
        pts += 22;
        reasons.push("檢出纖長絲狀金紅石線條");
      }
      if (f.whiteSnowballPct >= 12) {
        pts += 12;
        reasons.push("可見高對比透明晶體/鋯石微點");
      }
      return { pts, reasons };
    },
    manualHintIds: ["hint_silk"],
    supportingSignals: ["ftir_cor_unheated", "edxrf_low_fe_high_v", "raman_natural_ok"],
    contradictingSignals: ["glis_chalky", "ftir_cor_hpht", "edxrf_low_ga_syn"],
    nextCheckHint: "以 532nm 拉曼點測鋯石（1008 cm⁻¹ 峰形）與負晶 CO₂ 雙峰確認是否無燒！",
  },
  "inc-sp-be-diffused": {
    preferredHues: ["yellow_orange", "blue"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.immersionOrangeRimScore >= 18) {
        pts += Math.min(48, f.immersionOrangeRimScore * 0.78);
        reasons.push(`浸液白底檢出沿輪廓分佈之橘黃擴散色圈 (${f.immersionOrangeRimScore})`);
      }
      if (f.lightingGuess === "immersion") {
        pts += 14;
        reasons.push("浸液／白底漫射拍攝環境完全相符");
      }
      return { pts, reasons };
    },
    manualHintIds: ["hint_rim"],
    supportingSignals: ["ftir_flat_dry", "glis_chalky", "ftir_cor_3309"],
    contradictingSignals: ["ftir_cor_unheated"],
    nextCheckHint: "高危警示！FTIR 與 EDXRF 皆測不到輕元素 Be，務必停手送 LIBS / LA-ICP-MS 確診！",
  },

  "inc-em-colombia": {
    preferredHues: ["green"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.dominantHue === "green") {
        pts += 16;
        reasons.push("祖母綠主色調相符");
      }
      if (f.whiteSnowballPct >= 10 || f.copperGoldGlintPct >= 8) {
        pts += 18;
        reasons.push("偵測到透明高對比晶體／伴生黃鐵礦亮點");
      }
      if (f.lightingGuess === "brightfield") {
        pts += 10;
        reasons.push("明場透射光利於辨識鋸齒狀三相包體");
      }
      return { pts, reasons };
    },
    manualHintIds: ["hint_3phase"],
    supportingSignals: ["ftir_em_natural_water", "uvvis_em_810_low", "edxrf_low_fe_high_v", "raman_natural_ok"],
    contradictingSignals: ["ftir_flat_dry", "ftir_em_hydro", "uvvis_em_810_high", "edxrf_syn_metal"],
    nextCheckHint: "以 UV-Vis 確認極低 810 nm Fe²⁺，並用 785nm 拉曼檢查裂隙是否為無油／雪松油而非環氧樹脂。",
  },
  "inc-em-zambia": {
    preferredHues: ["green"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.dominantHue === "green") {
        pts += 15;
        reasons.push("深藍綠祖母綠主色調吻合");
      }
      if (f.brownDarkPlatePct >= 10) {
        pts += Math.min(34, f.brownDarkPlatePct * 0.85);
        reasons.push(`偵測到棕黑色黑雲母薄片色域 (${f.brownDarkPlatePct})`);
      }
      if (f.parallelLineScore >= 18) {
        pts += 10;
        reasons.push("伴隨筆直長針狀角閃石線性紋理");
      }
      return { pts, reasons };
    },
    manualHintIds: ["hint_mica"],
    supportingSignals: ["ftir_em_natural_water", "uvvis_em_810_high", "edxrf_high_fe"],
    contradictingSignals: ["ftir_flat_dry", "ftir_em_hydro", "uvvis_em_810_low", "edxrf_syn_metal"],
    nextCheckHint: "核對 UV-Vis 810 nm 強吸收帶 ＋ 785nm 裂隙查有無 1608 環氧樹脂。",
  },
  "inc-em-hydrothermal": {
    preferredHues: ["green"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.dominantHue === "green") pts += 12;
      if (f.parallelLineScore >= 24) {
        pts += Math.min(38, f.parallelLineScore * 0.65);
        reasons.push(`檢出規則平行／人字形折線生長紋 (${f.parallelLineScore})`);
      }
      if (f.copperGoldGlintPct >= 8) {
        pts += 10;
        reasons.push("伴隨金色微點（須核對是否為釘狀包體帽端）");
      }
      return { pts, reasons };
    },
    manualHintIds: ["hint_curved"],
    supportingSignals: ["ftir_em_hydro", "edxrf_syn_metal"],
    contradictingSignals: ["uvvis_em_810_low"],
    nextCheckHint: "立即查 FTIR 2990/2815/2680 水熱含氯尖峰與 EDXRF Cu/Ni/Cl！",
  },
  "inc-em-flux-veil": {
    preferredHues: ["green"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.dominantHue === "green") pts += 12;
      if (f.webNetworkScore >= 26) {
        pts += Math.min(34, f.webNetworkScore * 0.58);
        reasons.push(`檢出白色扭曲網狀蕾絲結構 (${f.webNetworkScore})`);
      }
      if (f.whiteSnowballPct >= 14) {
        pts += 12;
        reasons.push("白色不透明殘留助熔劑/鉑片亮斑");
      }
      return { pts, reasons };
    },
    manualHintIds: ["hint_web", "hint_metal"],
    supportingSignals: ["ftir_flat_dry", "edxrf_syn_metal"],
    contradictingSignals: ["ftir_em_natural_water"],
    nextCheckHint: "FTIR 掃描 5270 與 3694 cm⁻¹：若完全無通道水峰，100% 鎖定助熔劑法合成！",
  },

  "inc-spn-octahedra": {
    preferredHues: ["red", "blue", "purple_cyan"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.dominantHue === "red" || f.dominantHue === "blue") pts += 14;
      if (f.whiteSnowballPct >= 10 && f.webNetworkScore >= 16) {
        pts += 24;
        reasons.push("偵測到成排規則幾何晶體負晶群");
      }
      if (f.lightingGuess === "darkfield") pts += 8;
      return { pts, reasons };
    },
    manualHintIds: ["hint_octa_horse"],
    supportingSignals: ["raman_natural_ok", "glis_natural_ok"],
    contradictingSignals: ["raman_spinel_broad", "edxrf_low_ga_syn"],
    nextCheckHint: "務必以 532nm 拉曼量測 405 cm⁻¹ FWHM（須 <9 cm⁻¹）才可宣告天然無燒！",
  },
  "inc-gar-horsetail": {
    preferredHues: ["green", "yellow_orange"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.dominantHue === "green" || f.yellowGreenMineralPct >= 14) {
        pts += 16;
        reasons.push("翠榴石黃綠色基調吻合");
      }
      if (f.copperGoldGlintPct >= 12) {
        pts += Math.min(32, f.copperGoldGlintPct * 0.72);
        reasons.push(`偵測到金色絲縷狀反光纖維 (${f.copperGoldGlintPct})`);
      }
      if (f.triAxisSilkScore >= 18 || f.parallelLineScore >= 20) {
        pts += 12;
        reasons.push("放射狀絲狀線條特徵");
      }
      return { pts, reasons };
    },
    manualHintIds: ["hint_octa_horse", "hint_silk"],
    supportingSignals: ["raman_natural_ok", "uvvis_natural_ok"],
    contradictingSignals: [],
    nextCheckHint: "以拉曼確認鈣鐵榴石 ~875 cm⁻¹ 主峰排除 YAG 仿品，並細查核心有無熱蝕。",
  },
  "inc-tou-copper": {
    preferredHues: ["purple_cyan", "blue", "green"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.dominantHue === "purple_cyan" || f.dominantHue === "blue") {
        pts += 16;
        reasons.push("霓虹青藍帕拉伊巴主色吻合");
      }
      if (f.copperGoldGlintPct >= 12) {
        pts += Math.min(34, f.copperGoldGlintPct * 0.75);
        reasons.push(`檢出紅銅色金屬薄片反光 (${f.copperGoldGlintPct})`);
      }
      if (f.parallelLineScore >= 20) {
        pts += 12;
        reasons.push("伴隨平行中空生長管線條");
      }
      return { pts, reasons };
    },
    manualHintIds: ["hint_metal", "hint_curved"],
    supportingSignals: ["edxrf_cu_mn", "raman_natural_ok", "uvvis_natural_ok"],
    contradictingSignals: ["ftir_resin_oil", "raman_resin_1608"],
    nextCheckHint: "三關必過：FTIR 1340/1280 BO₃（防磷灰石）＋ EDXRF 含 Cu/Mn ＋ UV-Vis 700/900 nm。",
  },
  "inc-alx-flux": {
    preferredHues: ["purple_cyan", "green", "red"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.parallelLineScore >= 24) {
        pts += Math.min(34, f.parallelLineScore * 0.6);
        reasons.push(`檢出規則弧形生長紋 (${f.parallelLineScore})`);
      }
      if (f.whiteSnowballPct >= 10) {
        pts += 12;
        reasons.push("見金屬反光三角形白金片亮點");
      }
      return { pts, reasons };
    },
    manualHintIds: ["hint_curved", "hint_metal"],
    supportingSignals: ["ftir_flat_dry", "edxrf_syn_metal"],
    contradictingSignals: ["ftir_alx_natural"],
    nextCheckHint: "FTIR 掃描 4150/2403/2163 cm⁻¹ 結構氫三峰：全缺失即高度鎖定合成！",
  },

  // --- 鑽石 3 組 ---
  "inc-dia-natural-crystal": {
    preferredHues: ["colorless"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.dominantHue === "colorless") {
        pts += 18;
        reasons.push("無色／暗場中性主色與鑽石相符");
      }
      if (f.electricFlashPct < 18 && f.lightingGuess === "darkfield") {
        pts += 18;
        reasons.push("暗場下未見明顯紫藍／橘黃充填閃光");
      }
      if (f.whiteSnowballPct >= 6 && f.whiteSnowballPct <= 40) {
        pts += 10;
        reasons.push("可見自然白色羽裂或微晶反光");
      }
      return { pts, reasons };
    },
    manualHintIds: [],
    supportingSignals: ["ftir_dia_ia", "glis_natural_ok", "raman_natural_ok", "uvvis_natural_ok"],
    contradictingSignals: ["ftir_dia_3123", "glis_hpht_cross", "raman_dia_737_hpht", "edxrf_pb"],
    nextCheckHint: "切記！測出天然包體仍須確認 FTIR 是否 Type IIa，並以 GLIS + PL 徹底排除 HPHT 改色！",
  },
  "inc-dia-glass-laser": {
    preferredHues: ["colorless", "purple_cyan", "blue"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.electricFlashPct >= 18) {
        pts += Math.min(44, f.electricFlashPct * 0.72);
        reasons.push(`裂隙面檢出強烈紫藍／橘黃電光閃光 (${f.electricFlashPct})`);
      }
      if (f.parallelLineScore >= 22) {
        pts += 12;
        reasons.push("可見筆直線性通道特徵");
      }
      return { pts, reasons };
    },
    manualHintIds: ["hint_flash"],
    supportingSignals: ["edxrf_pb"],
    contradictingSignals: [],
    nextCheckHint: "以 EDXRF 確認 Pb/Bi/Br（高鉛玻璃充填鐵證），收購必須揭露淨度優化！",
  },
  "inc-dia-hpht-metal": {
    preferredHues: ["colorless"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.dominantHue === "colorless" && f.lightingGuess === "darkfield") {
        pts += 18;
        reasons.push("無色鑽石暗場深色不透明包體背景");
      }
      if (f.whiteSnowballPct >= 8 && f.electricFlashPct < 20) {
        pts += 16;
        reasons.push("邊緣具銀白金屬高光反射");
      }
      return { pts, reasons };
    },
    manualHintIds: ["hint_metal"],
    supportingSignals: ["glis_hpht_cross", "ftir_dia_iia", "edxrf_syn_metal"],
    contradictingSignals: ["ftir_dia_ia", "glis_natural_ok"],
    nextCheckHint: "立即送 GLIS 查立方八面體十字幾何分區＋持續磷光，並測試強磁鐵吸附反應！",
  },

  // --- 翡翠 3 組 ---
  "inc-jad-a-orangepeel": {
    preferredHues: ["green"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.dominantHue === "green") {
        pts += 16;
        reasons.push("翡翠綠色基調吻合");
      }
      if (f.webNetworkScore < 32 && f.milkyHazeScore >= 18) {
        pts += 26;
        reasons.push("表面過渡柔和無尖銳酸蝕網溝或死板絲網染料");
      }
      return { pts, reasons };
    },
    manualHintIds: [],
    supportingSignals: ["ftir_jad_a", "raman_natural_ok", "glis_natural_ok", "uvvis_natural_ok"],
    contradictingSignals: ["ftir_resin_oil", "glis_resin_glow", "uvvis_jade_c_dye"],
    nextCheckHint: "確認 532/785 拉曼 699 cm⁻¹ 硬玉峰 ＋ FTIR 無 3055/4060 ＋ UV-Vis 437 nm。",
  },
  "inc-jad-b-acidweb": {
    preferredHues: ["green", "colorless"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.webNetworkScore >= 26) {
        pts += Math.min(40, f.webNetworkScore * 0.65);
        reasons.push(`檢出高密度多向凹陷蜘蛛網狀溝槽 (${f.webNetworkScore})`);
      }
      if (f.lightingGuess !== "darkfield") {
        pts += 12;
        reasons.push("頂部反射／明場亮底呈現晶界紋路");
      }
      return { pts, reasons };
    },
    manualHintIds: ["hint_web"],
    supportingSignals: ["ftir_resin_oil", "glis_resin_glow", "raman_resin_1608"],
    contradictingSignals: ["ftir_jad_a"],
    nextCheckHint: "FTIR 同時檢核中紅外 3055/1730/1608 與近紅外 4060/4340/4620 鎖定 B 貨！",
  },
  "inc-jad-c-dyeweb": {
    preferredHues: ["green", "purple_cyan"],
    scoreImage: (f) => {
      let pts = 0;
      const reasons: string[] = [];
      if (f.dominantHue === "green" || f.dominantHue === "purple_cyan") {
        pts += 14;
        reasons.push("濃綠／紫羅蘭透射色調相符");
      }
      if (f.webNetworkScore >= 28) {
        pts += Math.min(42, f.webNetworkScore * 0.68);
        reasons.push(`檢出沿晶隙集中之高對比絲網狀色線 (${f.webNetworkScore})`);
      }
      if (f.lightingGuess === "brightfield" || f.lightingGuess === "immersion") {
        pts += 10;
        reasons.push("明場透射可見晶體本體發白、縫隙色濃");
      }
      return { pts, reasons };
    },
    manualHintIds: ["hint_web"],
    supportingSignals: ["uvvis_jade_c_dye", "ftir_resin_oil", "glis_resin_glow"],
    contradictingSignals: ["uvvis_natural_ok"],
    nextCheckHint: "以 UV-Vis 查 630–670 nm 寬廣模糊染色帶（缺天然 Cr 三銳線），並同步查 B 貨！",
  },
};

export interface RankedInclusionCandidate {
  entry: InclusionEntry;
  scorePct: number;
  imageReasons: string[];
  instrumentMatches: string[];
  instrumentConflicts: string[];
  nextCheckHint: string;
}

export interface InclusionRankingResult {
  candidates: RankedInclusionCandidate[];
  hasConflict: boolean;
  conflictSummary: string[];
  overallAdvice: string;
}

/**
 * 結合「顯微照片影像特徵」＋「鑑定師指定寶石種類/關鍵字」＋「前段精密儀器通過與異常證據」
 * 自動計算最可能的 Top 5 候選包裹體／處理／產地選項（100% 本機免 API Key）！
 */
export function rankInclusionCandidates(params: {
  gemCategory: string; // "all" | GemCategoryId
  gemFreeText?: string;
  visualFeatures: InclusionImageFeatures | null;
  manualHints: string[];
  instrumentSignals: string[];
}): InclusionRankingResult {
  const { gemCategory, gemFreeText = "", visualFeatures, manualHints, instrumentSignals } = params;
  const kw = gemFreeText.trim().toLowerCase();

  // 依寶石類別大幅縮小候選範圍（保留紅/藍剛玉共用「有燒雪球」與「火焰合成」交叉能力）
  const pool = INCLUSION_ATLAS.filter((inc) => {
    if (!gemCategory || gemCategory === "all") return true;
    if (gemCategory === "sapphire") {
      return (
        inc.gemCategory === "sapphire" ||
        inc.id === "inc-rb-heated" ||
        inc.id === "inc-rb-flame-fusion"
      );
    }
    if (gemCategory === "ruby") {
      return inc.gemCategory === "ruby" || inc.id === "inc-sp-be-diffused";
    }
    return inc.gemCategory === gemCategory;
  });

  const effectivePool = pool.length > 0 ? pool : INCLUSION_ATLAS;
  const signalMap = new Map(INSTRUMENT_EVIDENCE_ITEMS.map((i) => [i.id, i]));

  const ranked: RankedInclusionCandidate[] = effectivePool.map((entry) => {
    const profile = INCLUSION_PROFILES[entry.id];
    let rawScore = 30; // 基礎分
    const imageReasons: string[] = [];
    const instrumentMatches: string[] = [];
    const instrumentConflicts: string[] = [];

    // 1. 影像光學自動評分
    if (visualFeatures && profile) {
      const imgRes = profile.scoreImage(visualFeatures);
      rawScore += imgRes.pts;
      imageReasons.push(...imgRes.reasons);
      if (gemCategory === "all" && profile.preferredHues.includes(visualFeatures.dominantHue)) {
        rawScore += 10;
      }
    }

    // 2. 肉眼快速補充線索（若照片反光或失焦，補充 1 顆線索可精準校正）
    if (profile && manualHints.length > 0) {
      const hitHints = manualHints.filter((h) => profile.manualHintIds.includes(h));
      if (hitHints.length > 0) {
        rawScore += hitHints.length * 18;
        const labels = hitHints
          .map((id) => MANUAL_OBSERVATION_HINTS.find((x) => x.id === id)?.label)
          .filter(Boolean);
        imageReasons.push(`肉眼補充特徵命中：${labels.join("、")}`);
      }
    }

    // 3. 前段精密儀器證據融合（吻合大幅加權，矛盾扣分並發警示！）
    if (profile && instrumentSignals.length > 0) {
      for (const sigId of instrumentSignals) {
        const meta = signalMap.get(sigId);
        if (!meta) continue;
        if (profile.supportingSignals.includes(sigId)) {
          rawScore += meta.severity === "redflag" ? 26 : 16;
          instrumentMatches.push(`${meta.instrument}：${meta.label}`);
        } else if (profile.contradictingSignals.includes(sigId)) {
          rawScore -= meta.severity === "redflag" ? 24 : 14;
          instrumentConflicts.push(`與前段衝突 → ${meta.instrument}：${meta.label}`);
        }
      }
    }

    // 4. 鑑定師下方自填寶石說明關鍵字（如「鴿血」「無燒」「矢車菊」「緬甸」「莫三比克」「A貨」「B貨」）
    if (kw) {
      const hay = `${entry.gemName} ${entry.title} ${entry.origin} ${entry.statusLabel} ${entry.diagnosticMeaning}`.toLowerCase();
      const tokens = kw.split(/[\s,、/]+/).filter((t) => t.length >= 1);
      for (const t of tokens) {
        if (hay.includes(t)) {
          rawScore += 12;
          imageReasons.push(`符合指定關鍵字「${t}」`);
        }
      }
    }

    const scorePct = Math.max(8, Math.min(98, Math.round(rawScore)));
    return {
      entry,
      scorePct,
      imageReasons: Array.from(new Set(imageReasons)),
      instrumentMatches,
      instrumentConflicts,
      nextCheckHint: profile?.nextCheckHint || entry.ramanConfirm,
    };
  });

  ranked.sort((a, b) => b.scorePct - a.scorePct);
  const topCandidates = ranked.slice(0, 5);

  const conflictSummary: string[] = [];
  if (topCandidates[0] && topCandidates[0].instrumentConflicts.length > 0) {
    conflictSummary.push(...topCandidates[0].instrumentConflicts);
  }
  // 特別防漏規則：若鑽石檢出 Type IIa 但尚未勾選 GLIS/PL 通過，永遠強制提醒防 HPHT 改色
  if (
    gemCategory === "diamond" &&
    instrumentSignals.includes("ftir_dia_iia") &&
    !instrumentSignals.includes("glis_natural_ok")
  ) {
    conflictSummary.push("鑽石防漏警示：前段 FTIR 呈 Type IIa，即使顯微看似天然，未通過 GLIS ＋ 532/785nm PL 前嚴禁排除 HPHT 改色或合成！");
  }

  let overallAdvice = "請核對下方 Top 候選圖卡與顯微實拍，並確認前段所有必檢精密儀器無紅旗異常。";
  if (topCandidates[0]) {
    const top = topCandidates[0];
    if (top.entry.statusTag === "synthetic") {
      overallAdvice = `🚨 高危合成警訊！綜合影像與前段儀器證據，最可能指向「${top.entry.title}」（${top.scorePct}%），請立即依建議項目複核並攔截！`;
    } else if (top.entry.statusTag === "filled_treated") {
      overallAdvice = `🚨 高危充填／染色／擴散警訊！最可能為「${top.entry.title}」（${top.scorePct}%），切勿按天然未處理報價！`;
    } else if (top.entry.statusTag === "heated") {
      overallAdvice = `⚠️ 疑似熱處理特徵！最可能為「${top.entry.title}」（${top.scorePct}%），請確認 FTIR 與 GLIS 標註為有燒。`;
    } else {
      overallAdvice = `✅ 目前最可能指向「${top.entry.gemName}｜${top.entry.origin} — ${top.entry.statusLabel}」（${top.scorePct}%）；仍請確認一路檢查 SOP 全關無紅旗後才放行！`;
    }
  }

  return {
    candidates: topCandidates,
    hasConflict: conflictSummary.length > 0,
    conflictSummary,
    overallAdvice,
  };
}

/**
 * 產生內建顯微實拍模擬圖 DataURL（方便各分店初次使用時 1 秒點選體驗「免 Key 自動判讀」如何運作）
 */
export function generateDemoMicroscopePhoto(
  sample: "leadglass_ruby" | "mogok_silk" | "be_diffused" | "jade_c_dye" | "heated_snowball"
): { dataUrl: string; gemCategory: GemCategoryId; label: string; suggestedSignals: string[] } {
  const c = document.createElement("canvas");
  c.width = 480;
  c.height = 360;
  const ctx = c.getContext("2d")!;

  if (sample === "leadglass_ruby") {
    ctx.fillStyle = "#3f0612";
    ctx.fillRect(0, 0, 480, 360);
    // 藍紫與橘黃裂隙閃光
    ctx.fillStyle = "rgba(59,130,246,0.72)";
    ctx.beginPath();
    ctx.moveTo(45, 290);
    ctx.lineTo(195, 55);
    ctx.lineTo(295, 82);
    ctx.lineTo(155, 310);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(249,115,22,0.72)";
    ctx.beginPath();
    ctx.moveTo(255, 295);
    ctx.lineTo(355, 72);
    ctx.lineTo(435, 130);
    ctx.lineTo(340, 315);
    ctx.closePath();
    ctx.fill();
    // 氣泡
    for (const [x, y, r] of [
      [175, 160, 12],
      [205, 195, 7],
      [330, 170, 14],
      [355, 210, 8],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(15,23,42,0.75)";
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    return {
      dataUrl: c.toDataURL("image/jpeg", 0.9),
      gemCategory: "ruby",
      label: "示範實拍：紅寶裂隙藍橘閃光＋氣泡",
      suggestedSignals: ["edxrf_pb", "ftir_leadglass"],
    };
  }

  if (sample === "mogok_silk") {
    const grd = ctx.createRadialGradient(220, 180, 20, 240, 180, 260);
    grd.addColorStop(0, "#991b1b");
    grd.addColorStop(1, "#260308");
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 480, 360);
    ctx.strokeStyle = "rgba(253, 230, 138, 0.85)";
    const angles = [0, 60, 120];
    for (let i = 0; i < 60; i++) {
      const x = 40 + ((i * 67) % 390);
      const y = 30 + ((i * 53) % 290);
      const rad = (angles[i % 3] * Math.PI) / 180;
      const len = 34 + (i % 4) * 10;
      ctx.lineWidth = i % 3 === 0 ? 2 : 1.3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(rad) * len, y + Math.sin(rad) * len);
      ctx.stroke();
    }
    return {
      dataUrl: c.toDataURL("image/jpeg", 0.9),
      gemCategory: "ruby",
      label: "示範實拍：緬甸抹谷 60°/120° 密集短金紅石絲",
      suggestedSignals: ["ftir_cor_unheated", "edxrf_low_fe_high_v"],
    };
  }

  if (sample === "be_diffused") {
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, 480, 360);
    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.ellipse(240, 180, 155, 108, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fde047";
    ctx.beginPath();
    ctx.ellipse(240, 180, 118, 78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fefce8";
    ctx.beginPath();
    ctx.ellipse(240, 180, 86, 52, 0, 0, Math.PI * 2);
    ctx.fill();
    return {
      dataUrl: c.toDataURL("image/jpeg", 0.9),
      gemCategory: "sapphire",
      label: "示範實拍：二碘甲烷浸液腰圍橘黃擴散色圈",
      suggestedSignals: ["ftir_flat_dry"],
    };
  }

  if (sample === "jade_c_dye") {
    ctx.fillStyle = "#ecfdf5";
    ctx.fillRect(0, 0, 480, 360);
    ctx.strokeStyle = "#15803d";
    ctx.lineWidth = 4;
    for (let r = 0; r < 6; r++) {
      for (let col = 0; col < 7; col++) {
        const bx = col * 72 + (r % 2) * 24;
        const by = r * 64;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + 54, by + 12);
        ctx.lineTo(bx + 68, by + 52);
        ctx.lineTo(bx + 14, by + 62);
        ctx.closePath();
        ctx.stroke();
      }
    }
    return {
      dataUrl: c.toDataURL("image/jpeg", 0.9),
      gemCategory: "jadeite",
      label: "示範實拍：翡翠 C 貨沿晶粒縫隙濃綠絲網染色",
      suggestedSignals: ["uvvis_jade_c_dye", "ftir_resin_oil"],
    };
  }

  // heated_snowball
  ctx.fillStyle = "#3b0a0a";
  ctx.fillRect(0, 0, 480, 360);
  for (const [cx, cy, r1, r2] of [
    [155, 160, 56, 20],
    [325, 205, 44, 15],
    [250, 115, 32, 11],
  ]) {
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.beginPath();
    ctx.arc(cx, cy, r1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(cx, cy, r2, 0, Math.PI * 2);
    ctx.fill();
  }
  return {
    dataUrl: c.toDataURL("image/jpeg", 0.9),
    gemCategory: "ruby",
    label: "示範實拍：高溫熱處理雪球狀白化爆裂晶體",
    suggestedSignals: ["ftir_cor_3309"],
  };
}
