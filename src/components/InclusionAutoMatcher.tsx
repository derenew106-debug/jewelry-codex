"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { PILL_SPRING } from "@/lib/motion-presets";
import {
  Camera,
  Upload,
  SlidersHorizontal,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  ExternalLink,
  RotateCcw,
  Check,
  Loader2,
  Search,
  ZoomIn,
  X,
  Microscope,
  Database,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  FileText,
  Layers,
} from "lucide-react";
import { INSTRUMENT_EVIDENCE_ITEMS } from "@/lib/inclusion-analyzer";
import {
  runMultiPhotoLotusVisualSearch,
  type LotusConsensusSummary,
  type LotusVisualMatch,
  type VisionProgress,
} from "@/lib/lotus-vision-matcher";
import { compressImageFileToDataUrl, type StepDecision } from "@/lib/case-session";
import { computePrePhotoInstrumentVerdict } from "@/lib/quest-verdict-engine";
import { BRANCH_PROFILES } from "@/lib/branch-profiles";
import { loadCodexSettings } from "@/lib/settings";
import type { BranchId, EquipmentCode, GemCategoryId } from "@/types/codex";

export interface InclusionAutoMatcherProps {
  gemCategory: GemCategoryId | "all";
  onGemCategoryChange: (cat: GemCategoryId | "all") => void;
  gemFreeText: string;
  onGemFreeTextChange: (val: string) => void;
  instrumentSignals: string[];
  onToggleInstrumentSignal: (signalId: string) => void;
  onClearInstrumentSignals?: () => void;
  photoDataUrls: string[];
  onPhotosChange: (dataUrls: string[]) => void;
  adoptedInclusionId: string | null;
  onAdoptLotusMatch?: (match: LotusVisualMatch) => void;
  embeddedInSop?: boolean;
  sopProgressLabel?: string;
  /** 若由破關／SOP 頁嵌入，帶入當前 SOP 與關卡狀態讓拍照前推論完全同步 */
  activeSopId?: string;
  stepDecisions?: Record<string, StepDecision>;
  /** 所在分店（若未傳則自動讀取本機設定） */
  branchId?: BranchId;
}

function branchAllowsSignalGroup(branchId: BranchId, instGroup: string): boolean {
  const eq = BRANCH_PROFILES[branchId]?.equipment || BRANCH_PROFILES.yanji.equipment;
  const has = (code: EquipmentCode) => eq.includes(code);
  switch (instGroup) {
    case "FTIR":
      return has("FTIR");
    case "EDXRF":
      return has("EDXRF");
    case "GLIS":
      return has("GLIS");
    case "PL 光致發光":
      return has("PL");
    case "532/785 拉曼":
      return has("RAMAN_532") || has("RAMAN_785");
    case "UV-Vis-NIR":
      return has("UV_VIS_NIR");
    case "ID100":
      return has("ID100");
    case "UV 燈":
      return has("UV_LAMP");
    case "CCF 濾色鏡":
      return has("CCF");
    default:
      return true;
  }
}

const MAX_PHOTOS = 6;

const GEM_QUICK_OPTIONS: Array<{ id: GemCategoryId | "all"; label: string }> = [
  { id: "all", label: "全部（六大實驗室全搜）" },
  { id: "ruby", label: "紅寶石" },
  { id: "sapphire", label: "藍寶石 / 帕帕拉夏" },
  { id: "spinel", label: "尖晶石" },
  { id: "emerald", label: "祖母綠" },
  { id: "diamond", label: "鑽石" },
  { id: "jadeite", label: "翡翠" },
  { id: "garnet", label: "石榴石 / 翠榴石" },
  { id: "tourmaline", label: "碧璽 / 帕拉伊巴" },
  { id: "alexandrite", label: "亞歷山大 / 金綠寶石" },
  { id: "quartz", label: "水晶 / 石英" },
  { id: "pearl", label: "珍珠" },
  { id: "other_colored", label: "其他彩寶（橄欖石/坦桑/鋯石等）" },
];

export function InclusionAutoMatcher({
  gemCategory,
  onGemCategoryChange,
  gemFreeText,
  onGemFreeTextChange,
  instrumentSignals,
  onToggleInstrumentSignal,
  onClearInstrumentSignals,
  photoDataUrls,
  onPhotosChange,
  adoptedInclusionId,
  onAdoptLotusMatch,
  embeddedInSop = false,
  sopProgressLabel,
  activeSopId,
  stepDecisions,
  branchId: branchIdProp,
}: InclusionAutoMatcherProps) {
  const [storedBranchId, setStoredBranchId] = useState<BranchId>("yanji");

  useEffect(() => {
    setStoredBranchId(loadCodexSettings().branchId || "yanji");
    const onSettings = () => setStoredBranchId(loadCodexSettings().branchId || "yanji");
    window.addEventListener("codex:settings-updated", onSettings);
    return () => window.removeEventListener("codex:settings-updated", onSettings);
  }, []);

  const effectiveBranchId: BranchId = branchIdProp || storedBranchId;
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [matches, setMatches] = useState<LotusVisualMatch[]>([]);
  const [consensus, setConsensus] = useState<LotusConsensusSummary | null>(null);
  const [progress, setProgress] = useState<VisionProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [isSearching, setIsSearching] = useState(false);

  const [zoom, setZoom] = useState(100);
  const [bright, setBright] = useState(100);
  const [contrast, setContrast] = useState(105);
  const [showAutoCorrectedPreview, setShowAutoCorrectedPreview] = useState(false);
  const [showAllSignals, setShowAllSignals] = useState(false);
  /** 每張候選原石卡之「原網站註解與原始處理標註」預設收合，點選才展開 */
  const [expandedNotes, setExpandedNotes] = useState<Record<string, boolean>>({});
  const [previewSample, setPreviewSample] = useState<LotusVisualMatch | null>(null);

  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const runIdRef = useRef(0);

  // 確保預覽索引不越界
  useEffect(() => {
    if (photoDataUrls.length === 0) {
      setActivePhotoIdx(0);
    } else if (activePhotoIdx >= photoDataUrls.length) {
      setActivePhotoIdx(photoDataUrls.length - 1);
    }
  }, [photoDataUrls.length, activePhotoIdx]);

  // 僅在確實有至少 1 張顯微照片時才執行真實 DINOv2 多張聯合深度比對
  useEffect(() => {
    if (photoDataUrls.length === 0) {
      setMatches([]);
      setConsensus(null);
      setProgress(null);
      setErrorMsg("");
      setIsSearching(false);
      return;
    }

    const myRunId = ++runIdRef.current;
    let cancelled = false;
    setIsSearching(true);
    setErrorMsg("");

    const timer = window.setTimeout(async () => {
      try {
        const res = await runMultiPhotoLotusVisualSearch({
          photoDataUrls,
          gemCategory,
          gemFreeText,
          instrumentSignals,
          onProgress: (p) => {
            if (!cancelled && runIdRef.current === myRunId) setProgress(p);
          },
        });
        if (!cancelled && runIdRef.current === myRunId) {
          setMatches(res.matches);
          setConsensus(res.consensus);
          setIsSearching(false);
        }
      } catch (err) {
        if (!cancelled && runIdRef.current === myRunId) {
          setErrorMsg(
            err instanceof Error
              ? `深度視覺比對失敗：${err.message}`
              : "深度視覺模型載入失敗，請確認網路可下載模型並重試。"
          );
          setIsSearching(false);
        }
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [photoDataUrls, gemCategory, gemFreeText, instrumentSignals]);

  /** 支援一次批次上傳多張或連續加拍不同角度，自動追加（最多 6 張） */
  const handleAddFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const remaining = MAX_PHOTOS - photoDataUrls.length;
    if (remaining <= 0) return;
    const files = Array.from(fileList).slice(0, remaining);
    const compressedList: string[] = [];
    for (const f of files) {
      const url = await compressImageFileToDataUrl(f, 960, 0.85);
      compressedList.push(url);
    }
    const next = [...photoDataUrls, ...compressedList];
    onPhotosChange(next);
    setActivePhotoIdx(next.length - 1);
    setZoom(100);
    setBright(100);
    setContrast(105);
  };

  const removePhotoAt = (idx: number) => {
    const next = photoDataUrls.filter((_, i) => i !== idx);
    onPhotosChange(next);
  };

  /** 將鑑定師手動調整的「放大裁切＋亮度＋對比」實際燒錄成新圖並立即觸發 DINOv2 重新比對！ */
  const applyManualAdjustAndRematch = async () => {
    const curUrl = photoDataUrls[activePhotoIdx];
    if (!curUrl) return;
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("圖片解碼失敗"));
      el.src = curUrl;
    });
    const zoomFactor = Math.max(1, zoom / 100);
    const cropW = Math.max(48, Math.round(img.naturalWidth / zoomFactor));
    const cropH = Math.max(48, Math.round(img.naturalHeight / zoomFactor));
    const sx = Math.floor((img.naturalWidth - cropW) / 2);
    const sy = Math.floor((img.naturalHeight - cropH) / 2);
    const maxEdge = 900;
    const outScale = Math.min(1, maxEdge / Math.max(cropW, cropH));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(64, Math.round(cropW * outScale));
    canvas.height = Math.max(64, Math.round(cropH * outScale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.filter = `brightness(${bright}%) contrast(${contrast}%)`;
    ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, canvas.width, canvas.height);
    const bakedUrl = canvas.toDataURL("image/jpeg", 0.9);
    const next = [...photoDataUrls];
    next[activePhotoIdx] = bakedUrl;
    onPhotosChange(next);
    setZoom(100);
    setBright(100);
    setContrast(105);
    setShowAutoCorrectedPreview(false);
  };

  const toggleNote = (id: string) => {
    setExpandedNotes((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const visibleInstrumentSignals = useMemo(() => {
    const branchFiltered = INSTRUMENT_EVIDENCE_ITEMS.filter(
      (item) =>
        branchAllowsSignalGroup(effectiveBranchId, item.instrument) ||
        instrumentSignals.includes(item.id)
    );
    if (showAllSignals || gemCategory === "all") return branchFiltered;
    return branchFiltered.filter(
      (item) =>
        item.applicableGems.includes("all") ||
        item.applicableGems.includes(gemCategory) ||
        instrumentSignals.includes(item.id)
    );
  }, [effectiveBranchId, gemCategory, instrumentSignals, showAllSignals]);

  const groupedSignals = useMemo(() => {
    const groups: Record<string, typeof visibleInstrumentSignals> = {};
    for (const item of visibleInstrumentSignals) {
      if (!groups[item.instrument]) groups[item.instrument] = [];
      groups[item.instrument].push(item);
    }
    return Object.entries(groups);
  }, [visibleInstrumentSignals]);

  const activeSignalMetas = useMemo(() => {
    const m = new Map(INSTRUMENT_EVIDENCE_ITEMS.map((i) => [i.id, i]));
    return instrumentSignals.map((id) => m.get(id)).filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [instrumentSignals]);

  /** 尚未上傳顯微照片前，依已輸入的前段精密儀器證據即時推算可能性與必注意事項 */
  const prePhotoReport = useMemo(
    () =>
      computePrePhotoInstrumentVerdict({
        gemCategory,
        instrumentSignals,
        activeSopId,
        stepDecisions,
        branchId: effectiveBranchId,
      }),
    [gemCategory, instrumentSignals, activeSopId, stepDecisions, effectiveBranchId]
  );

  const getStatusBadgeClass = (tag: string) => {
    if (tag === "synthetic" || tag === "lead_glass" || tag === "diffused" || tag === "dyed_coated") {
      return "codex-badge-danger";
    }
    if (tag === "heated" || tag === "heated_flux" || tag === "oil_resin" || tag === "irradiated") {
      return "codex-badge-warn";
    }
    if (tag === "natural_unheated") return "codex-badge-success";
    return "";
  };

  const activePhotoUrl = photoDataUrls[activePhotoIdx] || null;
  const activePhotoSummary = consensus?.perPhotoBest.find((p) => p.photoIndex === activePhotoIdx + 1) || null;
  const displayPhotoUrl =
    showAutoCorrectedPreview && activePhotoSummary?.correctedPreviewUrl
      ? activePhotoSummary.correctedPreviewUrl
      : activePhotoUrl;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* ==================== 左側：多張顯微拍照管理 ＋ 下方寶石縮小範圍 ＋ 前段儀器證據 ==================== */}
      <section className="lg:col-span-5 space-y-4">
        <div className="codex-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="font-bold text-base">
                  {embeddedInSop ? "多張顯微實拍深度比對" : "1. 拍攝或上傳多張顯微照片"}
                </h2>
                <span className="codex-badge !text-[10px]">
                  <Layers className="w-3 h-3" /> {photoDataUrls.length}/{MAX_PHOTOS} 張
                </span>
              </div>
              <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                建議拍 2–4 張不同角度／不同照明（暗場、斜光、裂隙）聯合比對，精準度大幅提升！
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 w-full sm:w-auto pt-1 sm:pt-0">
              <input
                ref={camRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => {
                  handleAddFiles(e.target.files);
                  e.target.value = "";
                }}
                className="hidden"
              />
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  handleAddFiles(e.target.files);
                  e.target.value = "";
                }}
                className="hidden"
              />
              <button
                type="button"
                disabled={photoDataUrls.length >= MAX_PHOTOS}
                onClick={() => camRef.current?.click()}
                className="codex-btn-primary !min-h-[52px] !px-4 text-sm sm:text-base font-bold"
              >
                <Camera className="w-5 h-5 shrink-0" />
                <span>{photoDataUrls.length > 0 ? "加拍一張" : "拍目鏡"}</span>
              </button>
              <button
                type="button"
                disabled={photoDataUrls.length >= MAX_PHOTOS}
                onClick={() => fileRef.current?.click()}
                className="codex-btn-outline !min-h-[52px] !px-4 text-sm sm:text-base font-bold"
              >
                <Upload className="w-5 h-5 shrink-0" />
                <span>{photoDataUrls.length > 0 ? "批次加傳" : "多選上傳"}</span>
              </button>
            </div>
          </div>

          {activePhotoUrl ? (
            <div className="space-y-2.5">
              {/* 主檢視視窗 */}
              <div
                className="border bg-black overflow-auto h-60 flex items-center justify-center relative"
                style={{ borderColor: "var(--border-strong)" }}
              >
                <img
                  src={displayPhotoUrl || activePhotoUrl}
                  alt={`顯微實拍 #${activePhotoIdx + 1}`}
                  style={{
                    transform: showAutoCorrectedPreview ? "scale(1)" : `scale(${zoom / 100})`,
                    filter: showAutoCorrectedPreview ? "none" : `brightness(${bright}%) contrast(${contrast}%)`,
                    transformOrigin: "center center",
                    maxHeight: "100%",
                    maxWidth: "100%",
                    objectFit: "contain",
                  }}
                />
                <span className="absolute top-2 left-2 bg-black/75 text-white font-mono text-[11px] font-bold px-2 py-0.5">
                  照片 #{activePhotoIdx + 1} / {photoDataUrls.length}
                  {showAutoCorrectedPreview ? "（系統自動校正圖）" : ""}
                </span>
                {activePhotoSummary?.correctedPreviewUrl && (
                  <button
                    type="button"
                    onClick={() => setShowAutoCorrectedPreview((v) => !v)}
                    className="absolute top-2 right-2 bg-black/80 text-white text-[10px] font-bold px-2 py-0.5 border border-white/30 cursor-pointer hover:bg-black"
                  >
                    {showAutoCorrectedPreview ? "切回原始照片" : "檢視系統自動校正圖"}
                  </button>
                )}
                {isSearching && (
                  <div className="absolute inset-0 bg-black/70 text-white px-4 flex flex-col items-center justify-center gap-2 text-center">
                    <Loader2 className="w-6 h-6 animate-spin" />
                    <div className="text-xs font-bold">
                      {progress?.message || "正在執行 DINOv2 多張深度視覺比對..."}
                    </div>
                    <div className="w-48 h-1.5 bg-white/25 overflow-hidden">
                      <div
                        className="h-full bg-white transition-all duration-200"
                        style={{ width: `${progress?.percent || 15}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 多張縮圖列：點選切換主畫面、顯示各自命中摘要、一鍵加拍／移除 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold" style={{ color: "var(--muted)" }}>
                    已上傳角度清單（已算過的舊照片自動快取，加拍秒整合）：
                  </span>
                  <button
                    type="button"
                    onClick={() => onPhotosChange([])}
                    className="underline font-semibold"
                    style={{ color: "var(--danger)" }}
                  >
                    全部清空
                  </button>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {photoDataUrls.map((url, idx) => {
                    const isCur = idx === activePhotoIdx;
                    const bestForThis = consensus?.perPhotoBest.find((p) => p.photoIndex === idx + 1);
                    return (
                      <div
                        key={idx}
                        className="border relative overflow-hidden bg-black group"
                        style={{
                          borderColor: isCur ? "var(--text)" : "var(--border-strong)",
                          borderWidth: isCur ? "2px" : "1px",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setActivePhotoIdx(idx)}
                          className="w-full h-16 block cursor-pointer"
                          title={`切換檢視照片 #${idx + 1}`}
                        >
                          <img src={url} alt={`縮圖 #${idx + 1}`} className="w-full h-full object-cover" />
                        </button>
                        <span className="absolute top-0.5 left-0.5 bg-black/80 text-white font-mono text-[10px] font-bold px-1">
                          #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => removePhotoAt(idx)}
                          className="absolute top-0.5 right-0.5 bg-black/80 text-white p-0.5 hover:bg-red-700 cursor-pointer"
                          title="移除此張照片"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                        {bestForThis && (
                          <div
                            className="text-[10px] px-1 py-0.5 truncate text-center font-semibold"
                            style={{ background: "var(--surface-2)", color: "var(--text)" }}
                            title={`照片 #${idx + 1} 最像 ${bestForThis.sampleId} (${bestForThis.statusZh} ${bestForThis.visualSimPct}%)`}
                          >
                            {bestForThis.visualSimPct.toFixed(0)}% {bestForThis.statusZh.slice(0, 4)}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {photoDataUrls.length < MAX_PHOTOS && (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="border border-dashed h-16 flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer hover:opacity-80"
                      style={{ borderColor: "var(--border-strong)", color: "var(--muted)" }}
                      title="加傳更多角度照片提升判斷準確率"
                    >
                      <Plus className="w-4 h-4" />
                      <span>加傳角度</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 自動曝光診斷與目鏡裁切回報（過亮／過暗時自動護色補償！） */}
              {activePhotoSummary?.exposureReport && (
                <div
                  className="p-2.5 border text-xs space-y-1"
                  style={{
                    background:
                      activePhotoSummary.exposureReport.diagnosis === "balanced"
                        ? "var(--success-bg)"
                        : "var(--warn-bg)",
                    borderColor:
                      activePhotoSummary.exposureReport.diagnosis === "balanced"
                        ? "var(--success-border)"
                        : "var(--warn-border)",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5 font-bold">
                    <span>
                      自動曝光診斷：{activePhotoSummary.exposureReport.diagnosisZh}
                      {activePhotoSummary.exposureReport.croppedEyepiece ? "（已自動裁切目鏡黑圈）" : ""}
                    </span>
                    <span className="font-mono text-[10.5px]" style={{ color: "var(--muted)" }}>
                      中位亮度 {activePhotoSummary.exposureReport.medianLuma} / 對比跨距 {activePhotoSummary.exposureReport.contrastSpan}
                    </span>
                  </div>
                  <div className="text-[11px] leading-snug" style={{ color: "var(--text-soft)" }}>
                    {activePhotoSummary.exposureReport.actionSummaryZh}
                  </div>
                </div>
              )}

              {/* 手動微調暗場／過曝／放大並直接套用重算 */}
              <div className="codex-panel p-2.5 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-1.5 font-bold">
                  <span className="inline-flex items-center gap-1">
                    <SlidersHorizontal className="w-3.5 h-3.5" /> 手動微調亮度／對比／放大裁切
                  </span>
                  <div className="flex items-center gap-2">
                    {(zoom !== 100 || bright !== 100 || contrast !== 105) && (
                      <button
                        type="button"
                        onClick={applyManualAdjustAndRematch}
                        className="codex-btn-primary !py-0.5 !px-2 text-[11px]"
                      >
                        套用微調並重新比對
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setZoom(100);
                        setBright(100);
                        setContrast(105);
                      }}
                      className="underline text-[11px] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3 inline mr-0.5" /> 重置
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <label className="space-y-0.5">
                    <div>放大裁切 {zoom}%</div>
                    <input type="range" min={100} max={320} value={zoom} onChange={(e) => { setShowAutoCorrectedPreview(false); setZoom(Number(e.target.value)); }} className="w-full" />
                  </label>
                  <label className="space-y-0.5">
                    <div>亮度 {bright}%</div>
                    <input type="range" min={50} max={220} value={bright} onChange={(e) => { setShowAutoCorrectedPreview(false); setBright(Number(e.target.value)); }} className="w-full" />
                  </label>
                  <label className="space-y-0.5">
                    <div>對比 {contrast}%</div>
                    <input type="range" min={60} max={220} value={contrast} onChange={(e) => { setShowAutoCorrectedPreview(false); setContrast(Number(e.target.value)); }} className="w-full" />
                  </label>
                </div>
              </div>
            </div>
          ) : (
            <div className="border border-dashed p-6 text-center space-y-2.5" style={{ borderColor: "var(--border-strong)" }}>
              <Microscope className="w-7 h-7 mx-auto opacity-60" />
              <div className="text-sm font-bold">支援一次多選上傳或連續拍攝最多 {MAX_PHOTOS} 張顯微照片</div>
              <p className="text-xs leading-relaxed" style={{ color: "var(--muted)" }}>
                同一顆寶石從多個角度、焦平面與照明拍攝 2–4 張（如絲狀包體、晶體、裂隙），系統會<strong>自動裁切目鏡黑圈、自動偵測過亮／過暗並護色包圍補償</strong>，再以升級版 <strong>DINOv2-with-Registers ＋ 去中心化 ＋ CSLS（100% 免 API Key）</strong>聯合比對 <strong>2,466 張六大權威實驗室（Lotus / AIGS / SSEF / GGTL / AGL / Gem-A）真實原圖</strong>。
              </p>
            </div>
          )}
        </div>

        {/* 2. 照片正下方：鑑定師填選「是什麼寶石」協助縮小範圍 */}
        <div className="codex-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-sm">2. 選擇是什麼寶石（縮小真實圖庫範圍）</h3>
            <span className="codex-badge !text-[11px]">選定即重算</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {GEM_QUICK_OPTIONS.map((g) => {
              const active = gemCategory === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onGemCategoryChange(g.id)}
                  className={
                    active
                      ? "codex-btn-primary !min-h-[42px] !py-2 !px-3.5 text-xs sm:text-sm"
                      : "codex-btn-outline !min-h-[42px] !py-2 !px-3.5 text-xs sm:text-sm"
                  }
                >
                  {g.label}
                </button>
              );
            })}
          </div>

          <div>
            <label className="block text-xs font-bold mb-1" style={{ color: "var(--muted)" }}>
              補充特徵／宣稱產地關鍵字（選填，不填則 100% 依多張照片視覺相似度排序）
            </label>
            <input
              type="text"
              value={gemFreeText}
              onChange={(e) => onGemFreeTextChange(e.target.value)}
              placeholder="例如：Mogok、Mozambique、silk、glass、bubble..."
              className="codex-input text-sm"
            />
          </div>
        </div>

        {/* 3. 前段精密儀器已測證據 */}
        <div className="codex-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm">3. 前段精密儀器已測證據（自動連動交叉驗證）</h3>
              <p className="text-[11px] mt-0.5" style={{ color: "var(--muted)" }}>
                {sopProgressLabel ||
                  (instrumentSignals.length > 0
                    ? `已帶入 ${instrumentSignals.length} 項前段儀器證據，將於顯微比對時自動交叉檢核有無衝突`
                    : "目前尚未勾選任何前段儀器結果；可從「一路檢核 SOP」自動帶入或在此直接補點")}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {instrumentSignals.length > 0 && onClearInstrumentSignals && (
                <button
                  type="button"
                  onClick={onClearInstrumentSignals}
                  className="text-xs underline font-semibold cursor-pointer"
                  style={{ color: "var(--danger)" }}
                >
                  清空已選 ({instrumentSignals.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAllSignals((v) => !v)}
                className="text-xs underline cursor-pointer"
                style={{ color: "var(--muted)" }}
              >
                {showAllSignals ? "僅顯示目前寶石" : "顯示全儀器標籤"}
              </button>
            </div>
          </div>

          {/* 已勾選證據快刪列（一眼看清所有已帶入項，點 × 立即取消） */}
          {activeSignalMetas.length > 0 && (
            <div className="codex-panel p-2 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-bold text-[11px]" style={{ color: "var(--muted)" }}>
                目前生效（點 × 取消）：
              </span>
              {activeSignalMetas.map((sig) => (
                <button
                  key={`chip-${sig.id}`}
                  type="button"
                  onClick={() => onToggleInstrumentSignal(sig.id)}
                  className={`codex-badge !text-[11px] inline-flex items-center gap-1 cursor-pointer hover:opacity-80 ${
                    sig.severity === "redflag"
                      ? "codex-badge-danger"
                      : sig.severity === "warn"
                      ? "codex-badge-warn"
                      : "codex-badge-success"
                  }`}
                  title="點擊取消此項儀器證據"
                >
                  <span>{sig.label}</span>
                  <X className="w-3 h-3" />
                </button>
              ))}
            </div>
          )}

          <div className="space-y-2.5">
            {groupedSignals.map(([instName, items]) => (
              <div key={instName} className="space-y-1">
                <div className="text-[11px] font-bold tracking-wider uppercase" style={{ color: "var(--muted)" }}>
                  {instName}
                </div>
                <div className="flex flex-wrap gap-2">
                  {items.map((sig) => {
                    const active = instrumentSignals.includes(sig.id);
                    const colorStyle = active
                      ? sig.severity === "redflag"
                        ? { background: "var(--danger)", color: "#fff", borderColor: "var(--danger)" }
                        : sig.severity === "warn"
                        ? { background: "var(--warn)", color: "#fff", borderColor: "var(--warn)" }
                        : { background: "var(--success)", color: "#fff", borderColor: "var(--success)" }
                      : { background: "var(--surface)", color: "var(--text)", borderColor: "var(--border-strong)" };
                    return (
                      <button
                        key={sig.id}
                        type="button"
                        onClick={() => onToggleInstrumentSignal(sig.id)}
                        title={sig.shortDesc}
                        className="min-h-[42px] px-3 py-2 text-xs sm:text-sm font-semibold border transition-colors cursor-pointer text-left"
                        style={colorStyle}
                      >
                        {active && "✓ "}
                        {sig.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== 右側：拍照前儀器即時推論看板 ＋ 顯微綜合研判主看板 ==================== */}
      <section className="lg:col-span-7 space-y-4">
        {/* 狀態 A：尚未上傳顯微照片 */}
        {photoDataUrls.length === 0 && (
          <div className="space-y-4">
            {/* 若前段已有精密儀器證據：上傳顯微照片前即刻顯示可能性（%）＋ 必注意事項！ */}
            {prePhotoReport && prePhotoReport.verdict.hasAnyEvidence ? (
              <div
                className="border-2 p-4 sm:p-5 space-y-4"
                style={{
                  background:
                    prePhotoReport.verdict.gateStatus === "blocked_redflag"
                      ? "var(--danger-bg)"
                      : "var(--surface)",
                  borderColor:
                    prePhotoReport.verdict.gateStatus === "blocked_redflag"
                      ? "var(--danger)"
                      : "var(--text)",
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`codex-badge !text-[11px] ${
                          prePhotoReport.verdict.gateStatus === "blocked_redflag"
                            ? "codex-badge-danger"
                            : "codex-badge-info"
                        }`}
                      >
                        前段精密儀器即時推估（尚未加入顯微照）
                      </span>
                      <span className="codex-badge font-mono !text-[11px]">
                        已測 {prePhotoReport.verdict.completedSteps}/{prePhotoReport.verdict.totalSteps} 關 · 證據 {activeSignalMetas.length} 項
                      </span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-extrabold leading-snug">
                      目前最可能：{prePhotoReport.verdict.hypotheses[0]?.label}（
                      {prePhotoReport.verdict.hypotheses[0]?.probabilityPct}%）
                    </h2>
                  </div>
                </div>

                {/* 各結論可能性橫條 */}
                <div className="space-y-2">
                  {prePhotoReport.verdict.hypotheses.map((h, idx) => {
                    const barColor =
                      h.risk === "danger"
                        ? "var(--danger)"
                        : h.risk === "caution"
                        ? "var(--warn)"
                        : "var(--success)";
                    return (
                      <div
                        key={h.id}
                        className="p-3 border space-y-1.5"
                        style={{
                          background: "var(--surface)",
                          borderColor: idx === 0 ? barColor : "var(--border)",
                          borderLeftWidth: idx === 0 ? "4px" : "1px",
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-sm">{h.label}</div>
                            <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                              {h.subtitle}
                            </div>
                          </div>
                          <span className="font-mono font-extrabold text-lg shrink-0" style={{ color: barColor }}>
                            {h.probabilityPct}%
                          </span>
                        </div>
                        <div className="w-full h-1.5" style={{ background: "var(--surface-3)" }}>
                          <div className="h-full" style={{ width: `${h.probabilityPct}%`, background: barColor }} />
                        </div>
                        {h.supportingReasons.length > 0 && (
                          <div className="text-[11px]" style={{ color: "var(--text-soft)" }}>
                            <strong>依據：</strong>
                            {h.supportingReasons.join("；")}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* 產地傾向線索 */}
                {prePhotoReport.verdict.originHints.length > 0 && (
                  <div
                    className="p-3 border text-xs space-y-1"
                    style={{ background: "var(--info-bg)", borderColor: "var(--info-border)" }}
                  >
                    <div className="font-bold" style={{ color: "var(--info)" }}>
                      前段儀器產地傾向：
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {prePhotoReport.verdict.originHints.map((o, i) => (
                        <li key={i}>{o}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* 鑑定師必看：還有什麼要注意與尚缺的檢測 */}
                <div
                  className="p-3.5 border space-y-2 text-xs"
                  style={{ background: "var(--warn-bg)", borderColor: "var(--warn-border)" }}
                >
                  <div className="font-bold flex items-center gap-1.5" style={{ color: "var(--warn)" }}>
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>鑑定師請特別注意（防漏提醒與顯微必盯重點）：</span>
                  </div>
                  <ul className="list-disc pl-4 space-y-1 leading-relaxed" style={{ color: "var(--text)" }}>
                    {prePhotoReport.watchouts.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                  {prePhotoReport.verdict.recommendedTests.length > 0 && (
                    <div className="pt-2 border-t space-y-1" style={{ borderColor: "var(--warn-border)" }}>
                      <div className="font-bold" style={{ color: "var(--danger)" }}>
                        尚缺或建議補做之檢測（共 {prePhotoReport.verdict.recommendedTests.length} 項）：
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5" style={{ color: "var(--text)" }}>
                        {prePhotoReport.verdict.recommendedTests.slice(0, 4).map((t, i) => (
                          <li key={i}>
                            <strong>{t.instrument}</strong>：{t.reason}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="codex-panel p-3 text-xs flex items-start gap-2" style={{ color: "var(--text-soft)" }}>
                  <Microscope className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    <strong>下一步提升精準度：</strong>請於上方拍攝或上傳 1–4 張顯微鏡照片，系統會將實拍結果與上述前段精密儀器交叉比對，揪出潛在衝突並更新最終機率！
                  </span>
                </div>
              </div>
            ) : (
              /* 真的 0 照片且 0 前段儀器證據：絕不顯示虛假預設百分比 */
              <div className="codex-card p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <Search className="w-6 h-6 shrink-0 mt-0.5" style={{ color: "var(--muted)" }} />
                  <div className="space-y-1.5">
                    <h2 className="text-base sm:text-lg font-bold">
                      尚未輸入儀器結果或顯微照片
                    </h2>
                    <p className="text-sm leading-relaxed" style={{ color: "var(--text-soft)" }}>
                      您可以<strong>先勾選前段精密儀器證據（免拍照即可立即產出可能性與防漏注意事項）</strong>，或直接拍攝／上傳 <strong>1–6 張顯微實拍照片</strong> 進行六大實驗室深度比對。在沒有任何實測輸入前，系統不會顯示虛假預設百分比。
                    </p>
                  </div>
                </div>

                <div className="codex-panel p-3.5 text-xs space-y-1.5" style={{ color: "var(--muted)" }}>
                  <div className="font-bold flex items-center gap-1.5" style={{ color: "var(--text)" }}>
                    <Database className="w-3.5 h-3.5" /> 真實顯微比對引擎規格（100% 免 API Key）
                  </div>
                  <ul className="list-disc pl-5 space-y-1 leading-relaxed">
                    <li>
                      <strong>多張聯合投票</strong>：每張照片各自執行 4 角度抗旋轉（0°/90°/180°/270°）DINOv2 檢索並聚合共識，並保護單張拍到的局部高危特徵（鉛玻璃／合成／擴散）不被稀釋。
                    </li>
                    <li>
                      <strong>自動曝光校正與目鏡裁切</strong>：遇到過亮過曝、過暗或手機拍目鏡黑圈時自動裁入有效視場並以護色混合包圍比對。
                    </li>
                    <li>
                      <strong>六大實驗室精確溯源</strong>：整合 <strong>Lotus Hyperion ＋ AIGS ＋ SSEF ＋ GGTL ＋ AGL ＋ Gem-A</strong> 共 2,466 張真實顯微原圖。
                    </li>
                  </ul>
                </div>

                {!embeddedInSop && (
                  <div className="flex justify-end">
                    <Link href="/checklist" className="codex-btn-outline text-xs">
                      <ShieldCheck className="w-3.5 h-3.5" /> 前往一路檢核 SOP
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <div
            className="p-4 border text-sm font-semibold flex items-start gap-2"
            style={{ background: "var(--danger-bg)", borderColor: "var(--danger-border)", color: "var(--danger)" }}
          >
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <div>{errorMsg}</div>
          </div>
        )}

        {/* 狀態 B：比對進行中 */}
        {photoDataUrls.length > 0 && isSearching && (
          <div className="codex-card p-6 space-y-3">
            <div className="flex items-center gap-2.5 font-bold text-base">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>{progress?.message || "正在以本機 DINOv2 分析多張顯微照片..."}</span>
            </div>
            <div className="w-full h-2 border" style={{ borderColor: "var(--border-strong)", background: "var(--surface-2)" }}>
              <div
                className="h-full transition-all duration-300"
                style={{ width: `${progress?.percent || 12}%`, background: "var(--text)" }}
              />
            </div>
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              免 API Key 本機運算中：已計算過的照片會自動快取，之後再加拍新角度僅需 1–2 秒即可重新整合出更精準結果。
            </p>
          </div>
        )}

        {/* 狀態 C：超顯眼「根據照片最可能是什麼結果」主看板 ＋ 最像原石清單 */}
        {photoDataUrls.length > 0 && !isSearching && consensus && matches.length > 0 && (
          <>
            {/* ========== 超顯眼綜合研判主看板（第一視覺焦點！） ========== */}
            <div
              className="border-2 p-5 space-y-4"
              style={{
                background:
                  consensus.primaryVerdict.riskLevel === "danger"
                    ? "var(--danger-bg)"
                    : consensus.primaryVerdict.riskLevel === "warn"
                    ? "var(--warn-bg)"
                    : "var(--success-bg)",
                borderColor:
                  consensus.primaryVerdict.riskLevel === "danger"
                    ? "var(--danger)"
                    : consensus.primaryVerdict.riskLevel === "warn"
                    ? "var(--warn)"
                    : "var(--success)",
              }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="px-2.5 py-0.5 text-xs font-extrabold tracking-wide uppercase text-white"
                      style={{
                        background:
                          consensus.primaryVerdict.riskLevel === "danger"
                            ? "var(--danger)"
                            : consensus.primaryVerdict.riskLevel === "warn"
                            ? "var(--warn)"
                            : "var(--success)",
                      }}
                    >
                      {consensus.primaryVerdict.riskLevel === "danger"
                        ? "🚨 高危警示研判"
                        : consensus.primaryVerdict.riskLevel === "warn"
                        ? "⚠️ 疑似處理研判"
                        : "✅ 天然特徵傾向"}
                    </span>
                    <span className="codex-badge font-mono !text-[11px]">
                      聯合分析 {consensus.photoCount} 張實拍 × {consensus.poolSize} 張權威實驗室原圖 ({(consensus.elapsedMs / 1000).toFixed(1)}s)
                    </span>
                  </div>

                  {/* 超顯眼大字主結論 */}
                  <h2
                    className="text-xl sm:text-2xl font-extrabold tracking-tight leading-snug"
                    style={{
                      color:
                        consensus.primaryVerdict.riskLevel === "danger"
                          ? "var(--danger)"
                          : consensus.primaryVerdict.riskLevel === "warn"
                          ? "var(--warn)"
                          : "var(--success)",
                    }}
                  >
                    {consensus.primaryVerdict.headline}
                  </h2>

                  <p className="text-xs sm:text-sm font-semibold" style={{ color: "var(--text)" }}>
                    {consensus.primaryVerdict.subHeadline}
                  </p>
                </div>

                {/* 右上超大共識百分比框 */}
                <div
                  className="px-4 py-2.5 border text-center shrink-0"
                  style={{ background: "var(--surface)", borderColor: "var(--border-strong)" }}
                >
                  <div
                    className="font-mono text-2xl sm:text-3xl font-extrabold leading-none"
                    style={{
                      color:
                        consensus.primaryVerdict.riskLevel === "danger"
                          ? "var(--danger)"
                          : consensus.primaryVerdict.riskLevel === "warn"
                          ? "var(--warn)"
                          : "var(--success)",
                    }}
                  >
                    {consensus.primaryVerdict.topWeightPct}%
                  </div>
                  <div className="text-[11px] font-bold mt-1" style={{ color: "var(--muted)" }}>
                    多圖狀態共識
                  </div>
                </div>
              </div>

              {/* 局部高危特徵保護警示條（當多張照片中某 1 張抓出合成/鉛玻璃/擴散） */}
              {consensus.primaryVerdict.highRiskSpotAlert && (
                <div
                  className="p-3 border text-xs sm:text-sm font-bold flex items-start gap-2"
                  style={{ background: "var(--surface)", borderColor: "var(--danger)", color: "var(--danger)" }}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{consensus.primaryVerdict.highRiskSpotAlert}</span>
                </div>
              )}

              {/* 顯微視覺與前段精密儀器衝突警訊 */}
              {consensus.hasConflict && (
                <div
                  className="p-3 border space-y-1 text-xs"
                  style={{ background: "var(--surface)", borderColor: "var(--danger)" }}
                >
                  <div className="font-bold flex items-center gap-1.5" style={{ color: "var(--danger)" }}>
                    <AlertTriangle className="w-4 h-4 shrink-0" /> 顯微照片與前段精密儀器出現衝突（禁止放行，請複檢！）
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5" style={{ color: "var(--text)" }}>
                    {consensus.conflictWarnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 兩欄清晰視覺進度條：1. 最可能處理／天然狀態   2. 最可能產地傾向 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 border space-y-2" style={{ background: "var(--surface)", borderColor: "var(--border-strong)" }}>
                  <div className="text-xs font-extrabold">最可能「天然／處理／合成」研判分布</div>
                  <div className="space-y-2">
                    {consensus.statusConsensus.slice(0, 4).map((st) => {
                      const barColor =
                        st.statusTag === "synthetic" || st.statusTag === "lead_glass" || st.statusTag === "diffused" || st.statusTag === "dyed_coated"
                          ? "var(--danger)"
                          : st.statusTag === "heated" || st.statusTag === "heated_flux" || st.statusTag === "oil_resin"
                          ? "var(--warn)"
                          : "var(--success)";
                      return (
                        <div key={st.statusTag} className="space-y-0.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold truncate">{st.statusZh}</span>
                            <span className="font-mono font-bold shrink-0">{st.weightPct}%</span>
                          </div>
                          <div className="w-full h-2 overflow-hidden" style={{ background: "var(--surface-2)" }}>
                            <motion.div
                              className="h-full"
                              initial={{ width: 0 }}
                              animate={{ width: `${st.weightPct}%` }}
                              transition={PILL_SPRING}
                              style={{ background: barColor }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="p-3 border space-y-2" style={{ background: "var(--surface)", borderColor: "var(--border-strong)" }}>
                  <div className="text-xs font-extrabold">最可能「產地」傾向參考（須搭配 EDXRF／拉曼）</div>
                  {consensus.originConsensus.length > 0 ? (
                    <div className="space-y-2">
                      {consensus.originConsensus.map((o) => (
                        <div key={o.originZh} className="space-y-0.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold truncate">{o.originZh}</span>
                            <span className="font-mono font-bold shrink-0">{o.weightPct}%</span>
                          </div>
                          <div className="w-full h-2 overflow-hidden" style={{ background: "var(--surface-2)" }}>
                            <motion.div
                              className="h-full"
                              initial={{ width: 0 }}
                              animate={{ width: `${o.weightPct}%` }}
                              transition={PILL_SPRING}
                              style={{ background: "var(--text)" }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs py-2" style={{ color: "var(--muted)" }}>
                      最相像之樣本多屬通用／合成或產地未載明，請搭配 EDXRF 與拉曼確認。
                    </div>
                  )}
                </div>
              </div>

              {/* 多張照片各別最像命中總覽（上傳 >=2 張時顯示，讓鑑定師一眼掌握每張拍到了什麼） */}
              {consensus.perPhotoBest.length > 1 && (
                <div className="p-2.5 border text-xs space-y-1.5" style={{ background: "var(--surface)", borderColor: "var(--border)" }}>
                  <div className="font-bold" style={{ color: "var(--muted)" }}>
                    各張實拍照片獨立最高命中摘要（可看出不同角度是否呈現一致結論）：
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {consensus.perPhotoBest.map((pb) => (
                      <button
                        key={pb.photoIndex}
                        type="button"
                        onClick={() => setActivePhotoIdx(pb.photoIndex - 1)}
                        className={`codex-badge cursor-pointer ${getStatusBadgeClass(pb.statusTag)}`}
                      >
                        照片 #{pb.photoIndex} → {pb.gemZh}｜{pb.statusZh}｜{pb.originZh} ({pb.visualSimPct}%)
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!embeddedInSop && (
                <div className="flex justify-end">
                  <Link href="/checklist" className="codex-btn-outline !py-1 !px-2.5 text-xs" style={{ background: "var(--surface)" }}>
                    <ShieldCheck className="w-3.5 h-3.5" /> 回到一路檢核 SOP
                  </Link>
                </div>
              )}
            </div>

            {/* ========== Top 8 真實最像權威實驗室單顆原石清單（原網站註解預設收合、點選展開！） ========== */}
            <div className="space-y-3">
              <div className="text-xs font-bold px-0.5 flex items-center justify-between" style={{ color: "var(--muted)" }}>
                <span>真實比對最像的 Top {matches.length} 顆權威實驗室原石（點擊照片可 1:1 放大對照）</span>
                <span>原網站英文註解已收合，點選即可展開</span>
              </div>

              {matches.map((m, idx) => {
                const { item } = m;
                const isAdopted = adoptedInclusionId === item.id;
                const noteOpen = !!expandedNotes[item.id];
                const isHighRisk =
                  item.statusTag === "synthetic" ||
                  item.statusTag === "lead_glass" ||
                  item.statusTag === "diffused" ||
                  item.statusTag === "dyed_coated";

                const leftAccentColor = isHighRisk
                  ? "var(--danger)"
                  : item.statusTag === "heated" || item.statusTag === "heated_flux" || item.statusTag === "oil_resin"
                  ? "var(--warn)"
                  : "var(--success)";
                const outerBorderColor = isAdopted ? "var(--text)" : "var(--border)";
                const outerBorderWidth = isAdopted ? "2px" : "1px";

                return (
                  <article
                    key={item.id}
                    className="codex-card p-4 space-y-3 transition-colors"
                    style={{
                      borderTopColor: outerBorderColor,
                      borderRightColor: outerBorderColor,
                      borderBottomColor: outerBorderColor,
                      borderLeftColor: leftAccentColor,
                      borderTopWidth: outerBorderWidth,
                      borderRightWidth: outerBorderWidth,
                      borderBottomWidth: outerBorderWidth,
                      borderLeftWidth: "4px",
                    }}
                  >
                    {/* 卡片上方：最顯眼展示「中文可能結論 ＋ 產地 ＋ 實圖相似度」 */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="font-mono font-bold text-xs px-2 py-0.5 border"
                            style={{
                              background: idx === 0 ? "var(--text)" : "var(--surface-2)",
                              color: idx === 0 ? "var(--bg)" : "var(--text)",
                              borderColor: "var(--text)",
                            }}
                          >
                            #{idx + 1} 最像原石
                          </span>
                          <span className="font-mono text-xs font-bold codex-badge">{item.id}</span>
                          <span className="codex-badge codex-badge-info !text-[10.5px] font-bold">
                            {item.sourceLab || "Lotus Hyperion"}
                          </span>
                          {consensus.photoCount > 1 && (
                            <span className="codex-badge codex-badge-info !text-[11px]">
                              照片 #{m.matchedPhotoIndex} 命中
                            </span>
                          )}
                        </div>

                        {/* 顯眼中文結論大標題 */}
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <span className="text-base font-extrabold">{item.gemZh}</span>
                          <span className={`codex-badge font-bold ${getStatusBadgeClass(item.statusTag)}`}>
                            {item.statusZh}
                          </span>
                          <span className="text-sm font-bold" style={{ color: "var(--text-soft)" }}>
                            · {item.originZh}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="text-right">
                          <div className="font-mono font-extrabold text-xl leading-none">
                            {m.visualSimPct.toFixed(1)}%
                          </div>
                          <div className="text-[10px]" style={{ color: "var(--muted)" }}>
                            實圖相似度 ({m.bestRotationDeg}°)
                          </div>
                        </div>
                        {onAdoptLotusMatch && (
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.95 }}
                            onClick={() => onAdoptLotusMatch(m)}
                            className={
                              isAdopted
                                ? "codex-btn-primary !py-1.5 !px-3 text-xs"
                                : "codex-btn-outline !py-1.5 !px-3 text-xs"
                            }
                          >
                            {isAdopted ? (
                              <>
                                <Check className="w-3.5 h-3.5" /> 已採納
                              </>
                            ) : (
                              <>採納此對照</>
                            )}
                          </motion.button>
                        )}
                      </div>
                    </div>

                    {/* 真實原圖 ＋ 右側精簡摘要（原網站註解改點選才展開！） */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-start">
                      <div className="sm:col-span-5 space-y-1">
                        <button
                          type="button"
                          onClick={() => setPreviewSample(m)}
                          className="w-full border bg-black overflow-hidden relative group cursor-pointer block"
                          style={{ borderColor: "var(--border-strong)" }}
                          title="點擊 1:1 放大並排高清原圖"
                        >
                          <img
                            src={item.thumbUrl}
                            alt={`${item.id} ${item.gemRaw}`}
                            className="w-full h-36 object-cover"
                            loading="lazy"
                          />
                          <span className="absolute bottom-1.5 right-1.5 bg-black/75 text-white text-[10px] px-1.5 py-0.5 inline-flex items-center gap-1">
                            <ZoomIn className="w-3 h-3" /> 1:1 放大原圖
                          </span>
                        </button>
                        <div className="text-[10px] flex justify-between" style={{ color: "var(--muted)" }}>
                          <span>照明：{item.lighting || "-"}</span>
                          <span>FOV：{item.fov || "-"}</span>
                        </div>
                      </div>

                      <div className="sm:col-span-7 space-y-2 text-xs">
                        {/* 前段儀器吻合與衝突優先顯示 */}
                        {m.instrumentMatches.length > 0 && (
                          <div
                            className="p-2 border space-y-0.5"
                            style={{ background: "var(--success-bg)", borderColor: "var(--success-border)" }}
                          >
                            <div className="font-bold flex items-center gap-1" style={{ color: "var(--success)" }}>
                              <CheckCircle2 className="w-3.5 h-3.5" /> 與前段精密儀器吻合：
                            </div>
                            <ul className="list-disc pl-4 space-y-0.5">
                              {m.instrumentMatches.map((txt, i) => (
                                <li key={i}>{txt}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {m.instrumentConflicts.length > 0 && (
                          <div
                            className="p-2 border space-y-0.5"
                            style={{ background: "var(--danger-bg)", borderColor: "var(--danger-border)" }}
                          >
                            <div className="font-bold flex items-center gap-1" style={{ color: "var(--danger)" }}>
                              <AlertTriangle className="w-3.5 h-3.5" /> 與前段儀器衝突提醒：
                            </div>
                            <ul className="list-disc pl-4 space-y-0.5">
                              {m.instrumentConflicts.map((txt, i) => (
                                <li key={i}>{txt}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* 原網站註解：改為點選展開式！ */}
                        <div className="border" style={{ borderColor: "var(--border)" }}>
                          <button
                            type="button"
                            onClick={() => toggleNote(item.id)}
                            aria-expanded={noteOpen}
                            className="w-full px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold cursor-pointer"
                            style={{ background: "var(--surface-2)", color: "var(--text)" }}
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <FileText className="w-3.5 h-3.5" />
                              {noteOpen ? "收合原網站專家註解" : "檢視原網站專家註解與原始處理標註"}
                            </span>
                            {noteOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>

                          {noteOpen && (
                            <div className="p-3 space-y-1.5 border-t text-xs leading-relaxed" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
                              <div>
                                <strong>{item.sourceLab || "Lotus Hyperion"} 原始處理標註：</strong>
                                <span className="font-mono">{item.enhancement}</span>
                                {item.statusTag === "synthetic" &&
                                  item.enhancement.toLowerCase().includes("none detected") && (
                                    <span className="ml-1.5 font-semibold" style={{ color: "var(--danger)" }}>
                                      （註：指合成後未再經二次優化，本體仍屬合成寶石！）
                                    </span>
                                  )}
                              </div>
                              <div>
                                <strong>專家顯微特徵說明：</strong>
                                <span style={{ color: "var(--text-soft)" }}>
                                  {item.description || `（詳見 ${item.sourceLab || "Lotus"} 官網原檔）`}
                                </span>
                              </div>
                              {item.reference && (
                                <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                                  <strong>引用文獻：</strong> {item.reference}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* 單顆永久網址連結 */}
                        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ color: "var(--muted)" }}>
                          <span>攝影：{item.photographer || item.sourceLab || "Lotus Gemology"}</span>
                          <a
                            href={item.pageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="codex-btn-outline !py-1 !px-2 text-[11px] font-bold"
                          >
                            開啟 {item.sourceLab || "Lotus"} 官網原頁 ({item.id}) <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* 點擊放大：1:1 高清原圖並排對照燈箱 */}
      {previewSample && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-6"
          onClick={() => setPreviewSample(null)}
        >
          <div
            className="codex-card max-w-5xl w-full p-4 space-y-3 max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5" style={{ borderColor: "var(--border)" }}>
              <div>
                <div className="font-bold text-sm sm:text-base">
                  1:1 高清實拍對照 — {previewSample.item.id}（{previewSample.item.gemZh}｜{previewSample.item.statusZh}｜{previewSample.item.originZh}）
                </div>
                <div className="text-xs" style={{ color: "var(--muted)" }}>
                  由您的照片 #{previewSample.matchedPhotoIndex} 命中 · 實圖相似度 {previewSample.visualSimPct.toFixed(1)}%
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewSample.item.pageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="codex-btn-primary !py-1 !px-2.5 text-xs"
                >
                  {previewSample.item.sourceLab || "Lotus"} 官網原頁 ({previewSample.item.id}) <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewSample(null)}
                  className="codex-btn-outline !py-1 !px-2 text-xs"
                >
                  <X className="w-4 h-4" /> 關閉
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {photoDataUrls[previewSample.matchedPhotoIndex - 1] && (
                <div className="space-y-1">
                  <div className="text-xs font-bold">您的顯微實拍（照片 #{previewSample.matchedPhotoIndex}）</div>
                  <div className="bg-black border h-72 sm:h-80 flex items-center justify-center overflow-hidden" style={{ borderColor: "var(--border-strong)" }}>
                    <img
                      src={photoDataUrls[previewSample.matchedPhotoIndex - 1]}
                      alt="您的實拍"
                      className="max-w-full max-h-full object-contain"
                    />
                  </div>
                </div>
              )}
              <div className="space-y-1">
                <div className="text-xs font-bold">{previewSample.item.sourceLab || "Lotus Hyperion"} 高清原圖 ({previewSample.item.id})</div>
                <div className="bg-black border h-72 sm:h-80 flex items-center justify-center overflow-hidden" style={{ borderColor: "var(--border-strong)" }}>
                  <img src={previewSample.item.fullUrl} alt={previewSample.item.id} className="max-w-full max-h-full object-contain" />
                </div>
              </div>
            </div>

            <div className="codex-panel p-3 text-xs space-y-1 leading-relaxed">
              <div><strong>原始處理標註：</strong>{previewSample.item.enhancement}</div>
              <div><strong>照明 / FOV：</strong>{previewSample.item.lighting} ｜ {previewSample.item.fov}</div>
              <div><strong>專家說明：</strong>{previewSample.item.description}</div>
              {previewSample.item.reference && (
                <div><strong>權威文獻：</strong>{previewSample.item.reference}</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
