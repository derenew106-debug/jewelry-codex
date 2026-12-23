import type { GemCategoryId, NatureTag } from "@/types/codex";

export interface PlPeakSpec {
  /** 發射波長 (nm) */
  nm: number;
  /** 相對強度 (1~95) */
  height: number;
  /** 峰寬 (nm)，越小越尖銳（對應零聲子線 ZPL） */
  width: number;
  /** 圖上簡短標註 */
  label?: string;
  /** 是否為紅旗診斷峰 */
  alert?: boolean;
}

export interface PlSpectrumEntry {
  code: string;
  /** 對應 INSTRUMENT_EVIDENCE_ITEMS 的訊號 ID */
  signalId: string;
  gemCategory: GemCategoryId;
  gemName: string;
  title: string;
  laserNm: "532 nm" | "405 nm / 532 nm" | "532 nm / 785 nm";
  nature: NatureTag;
  treatmentLabel: string;
  minNm: number;
  maxNm: number;
  /** 寬廣背景斜坡（例如合成／染色強螢光背底） */
  backgroundSlope?: number;
  /** 寬聲子邊帶（phonon sideband） */
  sidebands?: Array<{ nm: number; height: number; width: number }>;
  peaks: PlPeakSpec[];
  keyLinesSummary: string;
  interpretation: string;
  tempNote: string;
  authoritySource: string;
  sourceUrl: string;
}

/**
 * 權威機構認證 PL（Photoluminescence 光致發光）標準圖譜資料庫
 * 嚴格依據 GIA (Gems & Gemology)、SSEF、Lotus Gemology、GRS、Gübelin 與 AGL 發表文獻建立
 */
export const PL_SPECTRA_CATALOG: PlSpectrumEntry[] = [
  {
    code: "PL-DIA-01",
    signalId: "pl_dia_natural_ok",
    gemCategory: "diamond",
    gemName: "無色／近無色鑽石",
    title: "天然未改色鑽石（無 737 SiV⁻、無異常 637>>575、無 Ni 883/884）",
    laserNm: "532 nm",
    nature: "natural",
    treatmentLabel: "天然未改色參考基準",
    minNm: 545,
    maxNm: 910,
    peaks: [
      { nm: 572.6, height: 84, width: 2.2, label: "572.6 鑽石拉曼" },
      { nm: 575.0, height: 14, width: 2.4, label: "575 NV⁰(弱)" },
      { nm: 637.0, height: 7, width: 2.6, label: "637(弱於575)" },
      { nm: 737.0, height: 1, width: 2.2, label: "無737" },
      { nm: 884.0, height: 1, width: 2.5, label: "無883/884" },
    ],
    keyLinesSummary: "僅見 572.6 nm 鑽石一階拉曼峰（或微弱天然 NV⁰ > NV⁻）；737 nm、596/597 nm、883/884 nm 皆缺失",
    interpretation:
      "以 532 nm 雷射激發時，鑽石本體一階拉曼峰（1332 cm⁻¹）對應發射波長 572.6 nm。未處理天然 Type Ia 鑽石通常在 575/637 nm 僅呈現極弱訊號或 NV⁰ ≥ NV⁻，且不含 SiV⁻（737 nm）與 Ni（883/884 nm）。",
    tempNote: "若 FTIR 測為 Type IIa，常溫 PL 訊號較弱，建議搭配 77K 液態氮降溫或長積分確認 637/575 比值與峰寬。",
    authoritySource: "GIA G&G (Breeding & Shigley 2009) / SSEF",
    sourceUrl: "https://www.gia.edu/gems-gemology",
  },
  {
    code: "PL-DIA-02",
    signalId: "pl_dia_cvd_737",
    gemCategory: "diamond",
    gemName: "無色／彩鑽（CVD 合成）",
    title: "CVD 實驗室合成鑽石 — 736.6/736.9 nm SiV⁻ 雙峰 ＋ 596/597 nm",
    laserNm: "532 nm",
    nature: "synthetic",
    treatmentLabel: "CVD 實驗室合成鐵證",
    minNm: 545,
    maxNm: 800,
    sidebands: [
      { nm: 615, height: 18, width: 26 },
      { nm: 675, height: 22, width: 32 },
    ],
    peaks: [
      { nm: 572.6, height: 50, width: 2.2, label: "572.6(鑽)" },
      { nm: 575.0, height: 48, width: 2.2, label: "575 NV⁰" },
      { nm: 596.5, height: 42, width: 2.4, label: "596/597!", alert: true },
      { nm: 637.0, height: 58, width: 2.3, label: "637 NV⁻" },
      { nm: 736.8, height: 92, width: 2.3, label: "737 SiV⁻!", alert: true },
    ],
    keyLinesSummary: "736.6 / 736.9 nm [Si-V]⁻ 矽空位雙峰（最關鍵鐵證）＋ 常見 596/597 nm 雙線 ＋ 575/637 NV",
    interpretation:
      "CVD 反應腔內石英視窗與載台會釋出痕量矽（Si），在 532 nm 雷射激發下幾乎穩定產生極具診斷性的 737 nm（736.6/736.9 nm 雙線）[Si-V]⁻ 峰；未經高溫退火之 CVD 亦常伴隨 596/597 nm 雙線。",
    tempNote: "737 nm SiV⁻ 在常溫 532 nm PL 即可明確檢出；77K 低溫下會裂分為 736.6 與 736.9 nm 雙尖峰。",
    authoritySource: "GIA G&G (Eaton-Magaña & Shigley 2016) / SSEF",
    sourceUrl: "https://www.gia.edu/gems-gemology",
  },
  {
    code: "PL-DIA-03",
    signalId: "pl_dia_hpht_treated",
    gemCategory: "diamond",
    gemName: "無色／黃鑽（HPHT 改色處理）",
    title: "HPHT 高溫高壓改色鑽石 — 637 nm NV⁻ ≫ 575 nm NV⁰ ＋ H3 (503.2) / H2 (986)",
    laserNm: "405 nm / 532 nm",
    nature: "treated",
    treatmentLabel: "HPHT 改色處理強烈警訊",
    minNm: 490,
    maxNm: 820,
    sidebands: [
      { nm: 528, height: 18, width: 18 },
      { nm: 678, height: 26, width: 28 },
    ],
    peaks: [
      { nm: 503.2, height: 64, width: 2.4, label: "503.2 H3!", alert: true },
      { nm: 572.6, height: 48, width: 2.2, label: "572.6" },
      { nm: 575.0, height: 18, width: 2.2, label: "575(弱)" },
      { nm: 637.0, height: 88, width: 2.0, label: "637 NV⁻≫575!", alert: true },
      { nm: 741.0, height: 8, width: 2.4, label: "741無/極弱" },
    ],
    keyLinesSummary: "Type IIa 呈現 637 nm (NV⁻) 強度遠高於 575 nm (NV⁰) 且峰寬極窄；常見 503.2 nm H3（488/405nm 激發）與近紅外 986.3 nm H2",
    interpretation:
      "天然褐色 Type IIa 鑽石經 HPHT 漂白成無色（D–F 色）時，高溫高壓使空位退火並釋出孤氮電子，造成 637 nm NV⁻ 強度明顯壓過 575 nm NV⁰（且 FWHM 異常窄化），並常伴隨 503.2 nm H3 與 785 nm 激發之 986.3 nm H2 峰。",
    tempNote: "Fisher & Spits (2000) 標準：503.2 nm H3 須用 405/488 nm 藍紫光激發最靈敏；637 vs 575 比值以 532 nm 低溫量測最精準。",
    authoritySource: "GIA G&G (Fisher & Spits 2000) / SSEF / GRS",
    sourceUrl: "https://www.gia.edu/gems-gemology",
  },
  {
    code: "PL-DIA-04",
    signalId: "pl_dia_hpht_syn_ni",
    gemCategory: "diamond",
    gemName: "無色／彩鑽（HPHT 合成）",
    title: "HPHT 實驗室合成鑽石 — 金屬觸媒 Ni 鎳雙線 882.9 / 884.6 nm",
    laserNm: "532 nm / 785 nm",
    nature: "synthetic",
    treatmentLabel: "HPHT 實驗室合成特徵",
    minNm: 550,
    maxNm: 920,
    peaks: [
      { nm: 572.6, height: 46, width: 2.5, label: "572.6" },
      { nm: 637.0, height: 42, width: 2.6, label: "637 NV⁻" },
      { nm: 882.9, height: 86, width: 2.4, label: "882.9 Ni!", alert: true },
      { nm: 884.6, height: 90, width: 2.4, label: "884.6 Ni!", alert: true },
    ],
    keyLinesSummary: "882.9 / 884.6 nm 鎳相關雙線（Ni 催化劑鐵證）＋ 484 nm Ni 峰（藍光激發）＋ 658 nm",
    interpretation:
      "HPHT 合成鑽石生長過程多使用 Fe-Ni-Co 金屬助熔劑，痕量鎳原子進入晶格後，在 532 nm 或 785 nm 雷射激發下會於 882.9 / 884.6 nm 產生極具特異性的雙峰（天然鑽石幾乎不見此特徵）。",
    tempNote: "785 nm 紅光雷射對 883/884 nm 區域極為靈敏，可與 GLIS 十字幾何分區＋持續磷光交叉印證。",
    authoritySource: "GIA G&G / SSEF",
    sourceUrl: "https://www.ssef.ch/research-publications/",
  },
  {
    code: "PL-DIA-05",
    signalId: "pl_dia_irrad_gr1",
    gemCategory: "diamond",
    gemName: "彩色鑽石（輻照／退火）",
    title: "人工輻照／退火彩鑽 — 741 nm GR1 強峰 ＋ 503.2 nm H3 ＋ 594 nm 關聯缺陷",
    laserNm: "532 nm",
    nature: "treated",
    treatmentLabel: "輻照／退火改色警訊",
    minNm: 545,
    maxNm: 800,
    sidebands: [{ nm: 675, height: 22, width: 30 }],
    peaks: [
      { nm: 572.6, height: 45, width: 2.3, label: "572.6" },
      { nm: 575.0, height: 62, width: 2.4, label: "575 NV⁰!" },
      { nm: 594.4, height: 52, width: 2.4, label: "594退火!", alert: true },
      { nm: 637.0, height: 74, width: 2.4, label: "637 NV⁻!", alert: true },
      { nm: 741.2, height: 92, width: 2.6, label: "741 GR1!", alert: true },
    ],
    keyLinesSummary: "741.2 nm GR1（中性空位）＋ 594.4 nm 退火線 ＋ 強 575/637 NV（粉鑽若非 550 寬帶而由 NV 主導即人工改色）",
    interpretation:
      "高劑量電子束或中子輻照會製造大量空位（741.2 nm GR1）；若後續進行高溫退火轉成粉／黃／橙彩鑽，會誘發強烈 575/637 nm NV 雙峰與 594 nm 退火標記。",
    tempNote: "須搭配 FTIR 近紅外 H1b（4935）/ H1c（5165）與顯微底尖傘狀色圈交叉確認。",
    authoritySource: "GIA G&G / SSEF",
    sourceUrl: "https://www.gia.edu/gems-gemology",
  },
  {
    code: "PL-SPI-01",
    signalId: "pl_spinel_unheated",
    gemCategory: "spinel",
    gemName: "尖晶石（天然未加熱）",
    title: "天然無燒尖晶石 Cr³⁺ PL — 極尖銳 685.5 nm 零聲子線（清晰風琴管 N-lines）",
    laserNm: "532 nm",
    nature: "natural",
    treatmentLabel: "天然未加熱（Unheated）金標準",
    minNm: 665,
    maxNm: 720,
    peaks: [
      { nm: 675.0, height: 22, width: 0.9, label: "675" },
      { nm: 685.5, height: 94, width: 0.75, label: "685.5 尖銳(無燒)" },
      { nm: 687.2, height: 34, width: 0.85, label: "687" },
      { nm: 689.2, height: 24, width: 0.9 },
      { nm: 697.5, height: 26, width: 1.4, label: "風琴管邊帶" },
      { nm: 707.5, height: 20, width: 1.6 },
    ],
    keyLinesSummary: "685.5 nm 主零聲子線（ZPL）極度尖銳、FWHM 窄，兩側伴隨根根分明的「風琴管（Organ-pipe）」N-lines",
    interpretation:
      "天然未加熱尖晶石晶格內 Mg²⁺ 與 Al³⁺ 高度有序排列，使 Cr³⁺ 發射線在 685.5 nm 呈現極細銳之單主峰，並於 675–715 nm 展現清晰分離的風琴管伴線。此與 532 nm 拉曼 405 cm⁻¹ FWHM（6–9 cm⁻¹）為國際三大實驗室共同認可之無燒鐵證。",
    tempNote: "常溫 532 nm 即可清楚判讀 685.5 nm 尖銳度與 N-lines 分離度！",
    authoritySource: "GIA G&G / Lotus Gemology / SSEF",
    sourceUrl: "https://www.lotusgemology.com/",
  },
  {
    code: "PL-SPI-02",
    signalId: "pl_spinel_heated_syn",
    gemCategory: "spinel",
    gemName: "尖晶石（加熱處理／合成）",
    title: "熱處理或合成尖晶石 Cr³⁺ PL — 685.5 nm 顯著展寬並紅移至 ~687–688 nm",
    laserNm: "532 nm",
    nature: "treated",
    treatmentLabel: "經過熱處理或火焰合成（金標準）",
    minNm: 665,
    maxNm: 720,
    sidebands: [{ nm: 695, height: 38, width: 11 }],
    peaks: [
      { nm: 687.5, height: 84, width: 4.2, label: "687.5 展寬紅移!(有燒/合成)", alert: true },
      { nm: 698.0, height: 36, width: 5.5, label: "風琴管糊併!", alert: true },
    ],
    keyLinesSummary: "主峰寬化模糊並紅移至 687–688 nm，原本根根分明的風琴管 N-lines 糊成寬駝峰",
    interpretation:
      "尖晶石只要經 >800°C 加熱處理（或高溫火焰法合成），就會發生不可逆的 Mg/Al 陽離子無序化（Cation Disorder），導致 Cr³⁺ 局域晶場多樣化，685.5 nm 尖峰瞬間大幅展寬、峰頂移向 ~687.5 nm，且伴線全數糊化。",
    tempNote: "切記搭配 532 nm 拉曼 405 cm⁻¹ FWHM（>11 cm⁻¹）與 EDXRF（Zn/Ga）進一步區分「天然有燒」vs「火焰法合成」。",
    authoritySource: "GIA G&G (Saeseaw et al. 2009) / Lotus / SSEF",
    sourceUrl: "https://www.lotusgemology.com/",
  },
  {
    code: "PL-RUB-01",
    signalId: "pl_ruby_natural_rline",
    gemCategory: "ruby",
    gemName: "紅寶石／粉紅剛玉",
    title: "剛玉 Cr³⁺ R-Line 銳雙線 — 692.8 nm (R₂) ＋ 694.2 nm (R₁)",
    laserNm: "532 nm",
    nature: "natural",
    treatmentLabel: "剛玉結構定種與含鐵淬滅參考",
    minNm: 665,
    maxNm: 730,
    sidebands: [{ nm: 708, height: 14, width: 8 }],
    peaks: [
      { nm: 692.8, height: 74, width: 0.8, label: "692.8 R₂" },
      { nm: 694.2, height: 95, width: 0.85, label: "694.2 R₁ (剛玉)" },
      { nm: 701.0, height: 18, width: 1.4, label: "N-lines" },
      { nm: 704.0, height: 15, width: 1.5 },
    ],
    keyLinesSummary: "極強且極銳利的 692.8 nm (R₂) 與 694.2 nm (R₁) 雙峰，直接區隔紅尖晶 (685.5) 與亞歷山大 (680.4)",
    interpretation:
      "剛玉晶格內的 Cr³⁺ 在 532 nm 激發下會於 692.8 / 694.2 nm 爆發出特徵 R 雙線。緬甸抹谷等低鐵大理岩型紅寶 R-line 發光極強；莫三比克／泰國等高鐵紅寶因 Fe³⁺ 淬滅效應發光明顯較弱。合成與天然紅寶均具 R-line，須配合 FTIR 3309/礦物峰、EDXRF Ga 與顯微包裹體判別天然與加熱。",
    tempNote: "532 nm 下紅寶 R-line 極易飽和，量測時請調低雷射功率或縮短曝光時間避免偵測器過載。",
    authoritySource: "GIA / SSEF / Lotus Gemology",
    sourceUrl: "https://www.gia.edu/gems-gemology",
  },
  {
    code: "PL-EME-01",
    signalId: "pl_emerald_cr",
    gemCategory: "emerald",
    gemName: "祖母綠",
    title: "祖母綠 Cr³⁺ PL — 680.6 nm (R₂) ＋ 683.6 nm (R₁) 與寬發射帶",
    laserNm: "532 nm",
    nature: "natural",
    treatmentLabel: "綠柱石 Cr³⁺ 定種與地質環境輔助",
    minNm: 660,
    maxNm: 760,
    sidebands: [{ nm: 712, height: 42, width: 22 }],
    peaks: [
      { nm: 680.6, height: 68, width: 1.1, label: "680.6 R₂" },
      { nm: 683.6, height: 92, width: 1.1, label: "683.6 R₁ (祖母綠)" },
      { nm: 712.0, height: 16, width: 14, label: "寬聲子帶" },
    ],
    keyLinesSummary: "680.6 / 683.6 nm R 雙線疊加於 690–750 nm 寬發射帶上（哥倫比亞低鐵發光較強；尚比亞高鐵淬滅較弱）",
    interpretation:
      "祖母綠（含鉻綠柱石）在 532 nm PL 呈現 680.6 / 683.6 nm 雙峰及寬聲子帶。低鐵哥倫比亞與助熔劑合成祖母綠常有極強 Cr PL；高鐵尚比亞祖母綠則受 Fe 抑制而訊號偏弱，有助搭配 FTIR 與 EDXRF 交叉核對。",
    tempNote: "裂隙注膠檢測時，因 532 nm 會激發強烈 Cr PL 背底淹沒 1608 cm⁻¹ 樹脂拉曼峰，故查裂隙膠務必切用 785 nm 紅光拉曼！",
    authoritySource: "GIA / SSEF / Gübelin",
    sourceUrl: "https://www.ssef.ch/research-publications/",
  },
  {
    code: "PL-ALX-01",
    signalId: "pl_alexandrite_cr",
    gemCategory: "alexandrite",
    gemName: "亞歷山大變色石",
    title: "金綠寶石 Cr³⁺ PL — 678.5 nm (R₂) ＋ 680.4 nm (R₁)（秒殺變色合成剛玉 694！）",
    laserNm: "532 nm",
    nature: "natural",
    treatmentLabel: "金綠寶石鐵證（排除變色剛玉仿品）",
    minNm: 660,
    maxNm: 725,
    sidebands: [{ nm: 702, height: 24, width: 14 }],
    peaks: [
      { nm: 678.5, height: 66, width: 0.9, label: "678.5 R₂" },
      { nm: 680.4, height: 94, width: 0.9, label: "680.4 R₁ (金綠寶石)" },
      { nm: 694.2, height: 1, width: 1.0, label: "無694剛玉" },
    ],
    keyLinesSummary: "銳利 678.5 / 680.4 nm Cr³⁺ 雙線（變色合成剛玉會落在 692.8 / 694.2 nm，一秒抓包！）",
    interpretation:
      "市面最常見的亞歷山大石仿品為「變色合成剛玉」，二者變色外觀極相似，但 532 nm PL 零點幾秒即可分勝負：真正金綠寶石在 678.5 / 680.4 nm，而剛玉在 692.8 / 694.2 nm，相差高達 14 nm 絕無誤判空間。",
    tempNote: "確認為金綠寶石後，務必續以 FTIR 4150/2403/2163 天然結構氫三峰與 EDXRF 排除提拉法／助熔劑合成亞歷山大石！",
    authoritySource: "GIA G&G / SSEF",
    sourceUrl: "https://www.gia.edu/gems-gemology",
  },
  {
    code: "PL-JAD-01",
    signalId: "pl_jade_natural_cr",
    gemCategory: "jadeite",
    gemName: "翡翠（天然 Cr 綠 vs 染色強背底）",
    title: "天然高鉻翡翠 PL — 691 / 694 nm 微弱 Cr³⁺ 銳線（無染料爆表寬螢光）",
    laserNm: "532 nm",
    nature: "natural",
    treatmentLabel: "天然含鉻翡翠參考（反例：C 貨寬螢光爆表）",
    minNm: 600,
    maxNm: 760,
    sidebands: [{ nm: 708, height: 16, width: 18 }],
    peaks: [
      { nm: 691.5, height: 78, width: 1.6, label: "691.5 Cr" },
      { nm: 694.0, height: 62, width: 1.8, label: "694 Cr" },
    ],
    keyLinesSummary: "天然含鉻綠翡翠見 691.5 / 694 nm Cr 峰；C 貨有機染料染色則出現整片爆表無結構寬螢光山坡",
    interpretation:
      "天然鉻致色翡翠於 532 nm 激發可見 691.5/694 nm 區間 Cr 發光峰；若遭有機綠色染料染色（C 貨）或大量灌膠（B 貨），常呈現極強寬廣無結構螢光斜坡，直接淹沒硬玉拉曼峰。",
    tempNote: "判別 B 貨請以 FTIR（3055/4060）為準，判別 C 貨請以 UV-Vis（630–670 寬帶 vs 691/655/637 三線）與顯微色網為準。",
    authoritySource: "GIA G&G / AIGS",
    sourceUrl: "https://www.gia.edu/gems-gemology",
  },
];

export const PL_SPECTRUM_BY_SIGNAL: Record<string, PlSpectrumEntry> = Object.fromEntries(
  PL_SPECTRA_CATALOG.map((item) => [item.signalId, item])
);
