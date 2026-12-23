import type { GemCategoryId } from "@/types/codex";

export type StepDecision = "pending" | "pass" | "redflag" | "need_retest";

export interface StepFtirSummary {
  code: string;
  title: string;
  similarityPct: number;
}

export interface AdoptedInclusionSummary {
  id: string;
  sourceLab: string;
  gemZh: string;
  originZh: string;
  statusTag: string;
  statusZh: string;
  visualSimPct: number;
}

export interface ActiveInspectionCase {
  updatedAt: string;
  caseNo: string;
  appraiser: string;
  gemCategory: GemCategoryId | "all";
  gemFreeText: string;
  activeSopId: string;
  stepDecisions: Record<string, StepDecision>;
  stepNotes: Record<string, string>;
  /** 每一台儀器關卡拍下或上傳之照片（輕量 JPEG Data URL） */
  stepPhotos: Record<string, string>;
  /** 該關卡透過本機免 Key 光譜對比得出之最佳吻合摘要 */
  stepFtirMatch: Record<string, StepFtirSummary>;
  /** 跨關累積之精密儀器實測證據 ID（自動帶入包裹體判讀融合引擎！） */
  instrumentSignals: string[];
  /** 最後顯微包裹體實拍圖（相容單張舊欄位） */
  inclusionPhoto: string | null;
  /** 多張不同角度／照明顯微包裹體實拍圖（支援最多 6 張聯合辨識大幅提高準確度！） */
  inclusionPhotos: string[];
  /** 鑑定師勾選之肉眼補充線索 */
  inclusionManualHints: string[];
  /** 鑑定師於自動候選中採納之包裹體 ID */
  adoptedInclusionId: string | null;
  /** 採納之六大實驗室顯微對照摘要（供最終綜合機率推論直接引用） */
  adoptedInclusionSummary: AdoptedInclusionSummary | null;
}

const STORAGE_KEY = "daqian_codex_active_case_v1";

export function createEmptyCase(sopId = "sop-diamond-colorless"): ActiveInspectionCase {
  return {
    updatedAt: new Date().toISOString(),
    caseNo: "",
    appraiser: "",
    gemCategory: "diamond",
    gemFreeText: "",
    activeSopId: sopId,
    stepDecisions: {},
    stepNotes: {},
    stepPhotos: {},
    stepFtirMatch: {},
    instrumentSignals: [],
    inclusionPhoto: null,
    inclusionPhotos: [],
    inclusionManualHints: [],
    adoptedInclusionId: null,
    adoptedInclusionSummary: null,
  };
}

export function loadActiveCase(): ActiveInspectionCase {
  if (typeof window === "undefined") return createEmptyCase();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyCase();
    const parsed = JSON.parse(raw) as Partial<ActiveInspectionCase>;
    const legacySingle = parsed.inclusionPhoto ? [parsed.inclusionPhoto] : [];
    const photos = Array.isArray(parsed.inclusionPhotos)
      ? parsed.inclusionPhotos
      : legacySingle;
    return {
      ...createEmptyCase(parsed.activeSopId || "sop-diamond-colorless"),
      ...parsed,
      stepDecisions: parsed.stepDecisions || {},
      stepNotes: parsed.stepNotes || {},
      stepPhotos: parsed.stepPhotos || {},
      stepFtirMatch: parsed.stepFtirMatch || {},
      instrumentSignals: Array.isArray(parsed.instrumentSignals) ? parsed.instrumentSignals : [],
      inclusionPhotos: photos,
      inclusionPhoto: photos[0] || null,
      inclusionManualHints: Array.isArray(parsed.inclusionManualHints) ? parsed.inclusionManualHints : [],
    };
  } catch {
    return createEmptyCase();
  }
}

export function saveActiveCase(next: ActiveInspectionCase, sourceId?: string): void {
  if (typeof window === "undefined") return;
  const payload: ActiveInspectionCase = {
    ...next,
    updatedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // 若使用者上傳極多高畫質照片逼近配額，優先保留文字紀錄與最後顯微照
    try {
      const slim: ActiveInspectionCase = {
        ...payload,
        stepPhotos: {},
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(slim));
    } catch {
      // 忽略瀏覽器儲存滿額
    }
  }
  window.dispatchEvent(
    new CustomEvent("codex:case-updated", { detail: { caseData: payload, sourceId } })
  );
}

/**
 * 將手機拍攝之高解析度圖片安全壓縮為清晰輕量 JPEG（預設長邊 <= 960px），
 * 兼顧顯微細節與 localStorage 跨頁即時保存！
 */
export function compressImageFileToDataUrl(
  file: File,
  maxEdge = 960,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("讀取照片失敗"));
    reader.onload = () => {
      const src = String(reader.result || "");
      const img = new Image();
      img.onerror = () => resolve(src);
      img.onload = () => {
        const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

/** 由 SOP ID 推算對應寶石類別 */
export function sopIdToGemCategory(sopId: string): GemCategoryId {
  if (sopId.includes("diamond")) return "diamond";
  if (sopId.includes("ruby")) return "ruby";
  if (sopId.includes("sapphire")) return "sapphire";
  if (sopId.includes("emerald")) return "emerald";
  if (sopId.includes("jadeite")) return "jadeite";
  if (sopId.includes("spinel")) return "spinel";
  if (sopId.includes("paraiba")) return "tourmaline";
  if (sopId.includes("alexandrite")) return "alexandrite";
  if (sopId.includes("pearl")) return "pearl";
  return "ruby";
}

/** 由寶石類別反查最適合的破關 SOP ID（無專屬 SOP 時回傳 null） */
export function gemCategoryToSopId(cat: GemCategoryId, ftirCode?: string): string | null {
  if (cat === "diamond") {
    if (ftirCode && ["DIA-T04", "DIA-T06", "DIA-T07", "DIA-T09"].includes(ftirCode)) {
      return "sop-diamond-fancy";
    }
    return "sop-diamond-colorless";
  }
  if (cat === "ruby") return "sop-ruby";
  if (cat === "sapphire") return "sop-sapphire";
  if (cat === "emerald") return "sop-emerald";
  if (cat === "jadeite") return "sop-jadeite";
  if (cat === "spinel") return "sop-spinel";
  if (cat === "tourmaline") return "sop-paraiba";
  if (cat === "alexandrite") return "sop-alexandrite";
  if (cat === "pearl" || cat === "organic_jade") return "sop-pearl";
  return null;
}
