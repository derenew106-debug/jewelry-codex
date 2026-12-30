export type GemCategoryId =
  | "diamond"
  | "ruby"
  | "sapphire"
  | "emerald"
  | "jadeite"
  | "spinel"
  | "tourmaline"
  | "alexandrite"
  | "pearl"
  | "quartz"
  | "nephrite"
  | "garnet"
  | "other_colored"
  | "organic_jade";

export type FtirMode = "transmission" | "reflection" | "both";
export type NatureTag = "natural" | "treated" | "synthetic" | "simulant";

export interface SpectralPeak {
  /** 波數 (cm⁻¹) 或 波長 (nm) */
  pos: number;
  /** 相對強度 0.05 ~ 1.0 */
  intensity: number;
  /** 半高寬 FWHM (cm⁻¹ 或 nm)，愈小愈尖銳 */
  width: number;
  /** 特徵峰註解 */
  label: string;
  /** 是否為關鍵診斷峰（會在圖上高對比標示） */
  diagnostic?: boolean;
}

export interface FtirSpectrumEntry {
  /** 唯一編號，如 DIA-T01、JAD-T03 */
  code: string;
  gemCategory: GemCategoryId;
  gemName: string;
  title: string;
  mode: FtirMode;
  nature: NatureTag;
  treatmentLabel: string;
  /** 圖譜預設顯示之核心波數摘要 */
  keyWavenumbers: number[];
  /** 合成標準曲線用之精確權威峰位列表 */
  peaks: SpectralPeak[];
  /** 基線吸收截止點（如透射模式 <1500 或 <2200 飽和區），若無則為 null */
  saturationBelow?: number | null;
  /** 是否有本體高波數平緩斜率或水吸收肩 */
  baselineHint?: "flat" | "diamond_intrinsic" | "beryl_water" | "silicate_reflection" | "carbonate" | "broad_water";
  /** 判讀重點說明 */
  interpretation: string;
  /** 必查防漏提醒 */
  antiOversightWarning: string;
  /** 嚴格認證之權威出處 */
  authoritySource: string;
  /** 對應權威參考網址 */
  sourceUrl: string;
  /** 實拍圖譜照片路徑（如 /data/ftir-book-photos/001.webp） */
  photoPath?: string;
  /** 190 筆實拍圖譜書中編號 (1–190) */
  bookNo?: number;
  /** 資料來源類型 */
  sourceKind?: "codex" | "book190";
  /** 寶石常規參數備註 */
  gemParams?: string;
}

export interface InstrumentProfile {
  /** FTIR 穿透與反射綜述 */
  ftirSummary: string;
  /** 532nm 綠光拉曼與 PL 光致發光 */
  raman532: {
    mainPeaks: string;
    plFeatures: string;
    notes: string;
  };
  /** 785nm 紅光拉曼 */
  raman785: {
    mainPeaks: string;
    advantage: string;
    notes: string;
  };
  /** EDXRF 成分與產地元素 */
  edxrf: {
    majorElements: string;
    traceMarkers: string;
    originClues: string;
  };
  /** GLIS 螢光與磷光成像 */
  glis: {
    fluorescence: string;
    phosphorescence: string;
    growthPattern: string;
  };
  /** UV-Vis-NIR 吸收光譜 */
  uvVisNir: {
    chromophores: string;
    keyBandsNm: string;
    treatmentClues: string;
  };
}

export interface GemMonograph {
  id: GemCategoryId;
  nameZh: string;
  nameEn: string;
  mineralFormula: string;
  riRange: string;
  sgRange: string;
  summary: string;
  /** 常見高危處理與仿品警示 */
  highRiskTraps: string[];
  instruments: InstrumentProfile;
  /** 關聯強制防漏 SOP ID */
  sopId: string;
  /** 權威參考直達連結 */
  references: { lab: string; title: string; url: string }[];
}

export interface InclusionEntry {
  id: string;
  gemCategory: GemCategoryId;
  gemName: string;
  title: string;
  origin: string;
  statusTag: "natural_unheated" | "heated" | "filled_treated" | "synthetic" | "origin_marker";
  statusLabel: string;
  visualFeatures: string;
  lightingMethod: string;
  ramanConfirm: string;
  diagnosticMeaning: string;
  authoritySource: string;
  referenceUrl: string;
}

export type BranchId = "yanji" | "jilin" | "taichung";

export type EquipmentCode =
  | "FTIR"
  | "GLIS"
  | "PL"
  | "UV_VIS_NIR"
  | "EDXRF"
  | "RAMAN_532"
  | "RAMAN_785"
  | "ID100"
  | "CCF"
  | "UV_LAMP"
  | "MICROSCOPE";

export type SopInstrumentName =
  | "FTIR 穿透"
  | "FTIR 反射"
  | "GLIS 螢光/磷光"
  | "PL 光致發光"
  | "532nm 綠光拉曼/PL"
  | "785nm 紅光拉曼"
  | "UV-Vis-NIR"
  | "EDXRF"
  | "ID100 鑽石初篩"
  | "CCF 濾色鏡"
  | "UV 燈 (365/254nm)"
  | "顯微鏡/光學";

export interface SopStep {
  id: string;
  order: number;
  instrument: SopInstrumentName;
  title: string;
  howToCheck: string;
  passCriteria: string;
  redFlagCriteria: string;
  relatedFtirCodes?: string[];
  authoritySource: string;
  /** 若為分店替代儀器關卡，標記其替代說明 */
  branchSubstituteNote?: string;
}

export interface AntiOversightSop {
  id: string;
  title: string;
  gemCategory: GemCategoryId;
  scenario: string;
  criticalWarning: string;
  steps: SopStep[];
}

export interface LabReferenceItem {
  id?: number;
  createdAt: string;
  sampleCode: string;
  gemName: string;
  instrument: "FTIR 穿透" | "FTIR 反射" | "532nm 拉曼/PL" | "785nm 拉曼" | "UV-Vis-NIR" | "EDXRF" | "GLIS" | "顯微包裹體";
  nature: NatureTag;
  treatmentNote: string;
  certRef: string;
  operator: string;
  /** 若由 .csv/.txt/.dpt 匯入之原始曲線資料（[x, y] 陣列） */
  curvePoints?: Array<[number, number]>;
  /** 若由圖片上傳（Base64 Data URL） */
  imageDataUrl?: string;
  notes: string;
}

export interface CodexSettings {
  geminiApiKey: string;
  geminiModel: string;
  theme: "light" | "dark";
  operatorName: string;
  defaultFtirYAxis: "transmittance" | "absorbance";
  branchId: BranchId;
}
