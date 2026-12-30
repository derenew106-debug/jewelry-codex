"use client";

import React, { useRef, useState } from "react";
import {
  Camera,
  Upload,
  FileSpreadsheet,
  Crosshair,
  RotateCcw,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  AlertTriangle,
} from "lucide-react";
import { parseSpectrumTextFile } from "@/lib/db";
import {
  extractCurveFromPhotoCanvas,
  matchCurveAgainstCodex,
  type DetectedPeak,
  type SpectrumMatchResult,
} from "@/lib/spectrum-matcher";
import { ALL_FTIR_SPECTRA, generateSyntheticFtirCurve } from "@/data/ftir-all";
import { rankUnknownGemFromFtir, type UnknownGemCandidate } from "@/lib/quest-verdict-engine";
import { FtirChartViewer } from "@/components/FtirChartViewer";
import { withBasePath } from "@/lib/asset-path";
import type { GemCategoryId } from "@/types/codex";

interface InlineFtirCaptureProps {
  /** 未知寶石起手模式 = 'all'；在特定 SOP 關卡內則帶入該寶石分類 */
  gemFilter: GemCategoryId | "all";
  defaultMode?: "transmittance" | "reflectance" | "absorbance";
  /** 模式 1：未知寶石起手，由系統彙整候選品項並一鍵開局 */
  isUnknownMode?: boolean;
  onSelectUnknownCandidate?: (
    candidate: UnknownGemCandidate,
    photoDataUrl: string | null
  ) => void;
  /** 模式 2：在 SOP 的 FTIR 關卡內直接比對並套用回該關卡 */
  onApplyMatchToStep?: (
    match: SpectrumMatchResult,
    photoDataUrl: string | null
  ) => void;
}

export function InlineFtirCapture({
  gemFilter,
  defaultMode = "transmittance",
  isUnknownMode = false,
  onSelectUnknownCandidate,
  onApplyMatchToStep,
}: InlineFtirCaptureProps) {
  const [specMode, setSpecMode] = useState<"transmittance" | "reflectance" | "absorbance">(
    defaultMode
  );
  const [leftWn, setLeftWn] = useState<number>(defaultMode === "reflectance" ? 1600 : 4000);
  const [rightWn, setRightWn] = useState<number>(defaultMode === "reflectance" ? 400 : 2000);
  const [photoSrc, setPhotoSrc] = useState<string | null>(null);
  const [leftPt, setLeftPt] = useState<{ x: number; y: number } | null>(null);
  const [rightPt, setRightPt] = useState<{ x: number; y: number } | null>(null);
  const [cropTop, setCropTop] = useState<number>(8);
  const [cropBottom, setCropBottom] = useState<number>(86);
  const [userCurve, setUserCurve] = useState<{
    label: string;
    points: Array<[number, number]>;
  } | null>(null);
  const [detectedPeaks, setDetectedPeaks] = useState<DetectedPeak[]>([]);
  const [matches, setMatches] = useState<SpectrumMatchResult[]>([]);
  const [unknownCandidates, setUnknownCandidates] = useState<UnknownGemCandidate[]>([]);
  const [selectedCode, setSelectedCode] = useState<string>("");
  const [rangeBounds, setRangeBounds] = useState<[number, number]>([4000, 2000]);
  const [statusMsg, setStatusMsg] = useState<string>("");

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const albumRef = useRef<HTMLInputElement>(null);
  const csvRef = useRef<HTMLInputElement>(null);

  const runMatch = (
    pts: Array<[number, number]>,
    label: string,
    modeOverride?: "transmittance" | "reflectance" | "absorbance"
  ) => {
    const activeMode = modeOverride ?? specMode;
    const filterArg = isUnknownMode ? "all" : gemFilter;
    const res = matchCurveAgainstCodex(pts, activeMode, filterArg);
    setUserCurve({ label, points: pts });
    setDetectedPeaks(res.detectedPeaks);
    setMatches(res.matches);
    setRangeBounds([Math.min(6000, Math.max(1600, res.maxWn)), Math.max(400, res.minWn)]);

    if (res.matches.length > 0) {
      setSelectedCode(res.matches[0].entry.code);
      if (isUnknownMode) {
        const ranked = rankUnknownGemFromFtir(res.matches);
        setUnknownCandidates(ranked);
        setStatusMsg(
          `比對完成！偵測到 ${res.detectedPeaks.length} 個特徵峰，最可能品項為「${ranked[0]?.gemName}」（${ranked[0]?.probabilityPct}%），點下方卡片即可直接進入專屬破關排查！`
        );
      } else {
        setStatusMsg(
          `自動比對完成：偵測 ${res.detectedPeaks.length} 峰，最高吻合 ${res.matches[0].entry.code}（${res.matches[0].similarityPct}%）`
        );
      }
    } else {
      setUnknownCandidates([]);
      setStatusMsg("目前波段未匹配到標準譜，請檢查穿透／反射模式或重新點選左右刻度。");
    }
  };

  const redrawCanvas = (
    img: HTMLImageElement,
    lp: { x: number; y: number } | null,
    rp: { x: number; y: number } | null,
    topPct: number,
    botPct: number,
    lWn = leftWn,
    rWn = rightWn
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const maxW = 720;
    const scale = Math.min(1, maxW / img.naturalWidth);
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const yT = (canvas.height * topPct) / 100;
    const yB = (canvas.height * botPct) / 100;
    ctx.strokeStyle = "rgba(37, 99, 235, 0.85)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(0, yT);
    ctx.lineTo(canvas.width, yT);
    ctx.moveTo(0, yB);
    ctx.lineTo(canvas.width, yB);
    ctx.stroke();
    ctx.setLineDash([]);

    if (lp) {
      ctx.strokeStyle = "#dc2626";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(lp.x, 0);
      ctx.lineTo(lp.x, canvas.height);
      ctx.stroke();
      ctx.fillStyle = "#dc2626";
      ctx.fillRect(Math.min(canvas.width - 104, lp.x + 4), 8, 100, 24);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 13px sans-serif";
      ctx.fillText(`左 ${lWn}`, Math.min(canvas.width - 96, lp.x + 10), 25);
    }
    if (rp) {
      ctx.strokeStyle = "#16a34a";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(rp.x, 0);
      ctx.lineTo(rp.x, canvas.height);
      ctx.stroke();
      ctx.fillStyle = "#16a34a";
      ctx.fillRect(Math.max(4, rp.x - 104), 8, 100, 24);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 13px sans-serif";
      ctx.fillText(`右 ${rWn}`, Math.max(12, rp.x - 96), 25);
    }
  };

  const handlePhotoFile = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      setPhotoSrc(dataUrl);
      setLeftPt(null);
      setRightPt(null);
      setMatches([]);
      setUnknownCandidates([]);
      setUserCurve(null);
      setStatusMsg("步驟 1／2：請在下方照片點擊「左邊波數刻度線」（紅線）！");
      const img = new Image();
      img.onload = () => {
        imgRef.current = img;
        window.setTimeout(() => redrawCanvas(img, null, null, cropTop, cropBottom), 40);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleCanvasTap = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * canvas.width);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * canvas.height);

    if (!leftPt) {
      const lp = { x, y };
      setLeftPt(lp);
      redrawCanvas(img, lp, null, cropTop, cropBottom);
      setStatusMsg(`步驟 2／2：已定左刻度 ${leftWn}，請再點擊「右邊波數刻度線」（綠線）！`);
    } else if (!rightPt) {
      const rp = { x, y };
      setRightPt(rp);
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pts = extractCurveFromPhotoCanvas(
        canvas,
        leftPt,
        rp,
        cropTop / 100,
        cropBottom / 100,
        leftWn,
        rightWn
      );
      redrawCanvas(img, leftPt, rp, cropTop, cropBottom);
      if (pts.length > 10) {
        runMatch(pts, `手機翻拍 (${leftWn}–${rightWn} cm⁻¹)`);
      } else {
        setStatusMsg("抽取曲線範圍過窄，請重新點擊左、右兩側刻度線。");
      }
    } else {
      const lp = { x, y };
      setLeftPt(lp);
      setRightPt(null);
      redrawCanvas(img, lp, null, cropTop, cropBottom);
      setStatusMsg(`已重設左刻度 ${leftWn}，請點擊右刻度 ${rightWn}。`);
    }
  };

  const handleCsvUpload = async (file?: File) => {
    if (!file) return;
    const pts = parseSpectrumTextFile(await file.text());
    if (pts.length < 10) {
      setStatusMsg("檔案格式無法解析，請上傳兩欄數值之 .csv / .txt / .dpt 檔案。");
      return;
    }
    runMatch(pts, file.name);
  };

  const loadQuickDemo = (
    code: string,
    label: string,
    minW: number,
    maxW: number,
    mode: "transmittance" | "reflectance"
  ) => {
    const entry = ALL_FTIR_SPECTRA.find((s) => s.code === code);
    if (!entry) return;
    setSpecMode(mode);
    setLeftWn(maxW);
    setRightWn(minW);
    const pts = generateSyntheticFtirCurve(entry, {
      minWavenumber: minW,
      maxWavenumber: maxW,
      step: 6,
      yAxisMode: mode,
    }).map((p): [number, number] => [p.x, p.y]);
    runMatch(pts, label, mode);
  };

  const activeMatch =
    matches.find((m) => m.entry.code === selectedCode) || matches[0] || null;

  return (
    <div className="space-y-4">
      {/* 手機大按鈕拍攝／匯入區 */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <input
          ref={camRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => {
            handlePhotoFile(e.target.files?.[0]);
            e.target.value = "";
          }}
          className="hidden"
        />
        <input
          ref={albumRef}
          type="file"
          accept="image/*"
          onChange={(e) => {
            handlePhotoFile(e.target.files?.[0]);
            e.target.value = "";
          }}
          className="hidden"
        />
        <input
          ref={csvRef}
          type="file"
          accept=".csv,.txt,.dpt,.asc"
          onChange={(e) => {
            handleCsvUpload(e.target.files?.[0]);
            e.target.value = "";
          }}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => camRef.current?.click()}
          className="codex-btn-primary min-h-[54px] text-base font-bold"
        >
          <Camera className="w-6 h-6 shrink-0" />
          <span>直接拍 FTIR 螢幕</span>
        </button>
        <button
          type="button"
          onClick={() => albumRef.current?.click()}
          className="codex-btn-outline min-h-[52px] text-sm sm:text-base font-bold"
        >
          <Upload className="w-5 h-5 shrink-0" />
          <span>從相簿選光譜圖</span>
        </button>
        <button
          type="button"
          onClick={() => csvRef.current?.click()}
          className="codex-btn-outline min-h-[52px] text-sm sm:text-base font-bold"
        >
          <FileSpreadsheet className="w-5 h-5 shrink-0" />
          <span>匯入 .csv / .dpt 檔</span>
        </button>
      </div>

      {/* 模式與波數刻度快選（單行大按鈕好按） */}
      <div className="codex-panel p-3 space-y-2.5">
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              ["transmittance", "穿透 %T"],
              ["reflectance", "反射 %R"],
              ["absorbance", "吸光 Abs"],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setSpecMode(m);
                const nl = m === "reflectance" ? 1600 : 4000;
                const nr = m === "reflectance" ? 400 : 2000;
                setLeftWn(nl);
                setRightWn(nr);
                if (userCurve) runMatch(userCurve.points, userCurve.label, m);
              }}
              className={
                specMode === m
                  ? "codex-btn-primary !min-h-[44px] !py-2 text-sm"
                  : "codex-btn-outline !min-h-[44px] !py-2 text-sm"
              }
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
          <span className="font-bold" style={{ color: "var(--muted)" }}>
            儀器刻度：
          </span>
          {[
            [6000, 1000],
            [4000, 2000],
            [4000, 1000],
            [1600, 400],
          ].map(([l, r]) => {
            const active = leftWn === l && rightWn === r;
            return (
              <button
                key={`${l}-${r}`}
                type="button"
                onClick={() => {
                  setLeftWn(l);
                  setRightWn(r);
                  if (r === 400) setSpecMode("reflectance");
                  if (imgRef.current) {
                    redrawCanvas(imgRef.current, leftPt, rightPt, cropTop, cropBottom, l, r);
                  }
                }}
                className={
                  active
                    ? "codex-btn-primary !min-h-[40px] !py-1.5 !px-3 text-xs sm:text-sm font-mono"
                    : "codex-btn-outline !min-h-[40px] !py-1.5 !px-3 text-xs sm:text-sm font-mono"
                }
              >
                {l}→{r}
              </button>
            );
          })}
        </div>

        {isUnknownMode && !photoSrc && matches.length === 0 && (
          <div className="pt-2.5 border-t flex flex-wrap items-center gap-2 text-xs sm:text-sm" style={{ borderColor: "var(--border)" }}>
            <span style={{ color: "var(--muted)" }}>範例快測：</span>
            <button
              type="button"
              onClick={() => loadQuickDemo("JAD-T03", "範例：翡翠 B 貨環氧", 2000, 4000, "transmittance")}
              className="codex-btn-outline !min-h-[40px] !py-1.5 !px-3 text-xs sm:text-sm"
            >
              測翡翠 B 貨
            </button>
            <button
              type="button"
              onClick={() => loadQuickDemo("COR-T05", "範例：有燒紅寶 3309", 1500, 4000, "transmittance")}
              className="codex-btn-outline !min-h-[40px] !py-1.5 !px-3 text-xs sm:text-sm"
            >
              測有燒剛玉
            </button>
            <button
              type="button"
              onClick={() => loadQuickDemo("DIA-T08", "範例：Type IIa 無色鑽", 1000, 4000, "transmittance")}
              className="codex-btn-outline !min-h-[40px] !py-1.5 !px-3 text-xs sm:text-sm"
            >
              測 Type IIa 鑽石
            </button>
            <button
              type="button"
              onClick={() => loadQuickDemo("EME-T04", "範例：祖母綠環氧樹脂", 2000, 4000, "transmittance")}
              className="codex-btn-outline !min-h-[40px] !py-1.5 !px-3 text-xs sm:text-sm"
            >
              測注膠祖母綠
            </button>
          </div>
        )}
      </div>

      {/* 狀態引導條 */}
      {statusMsg && (
        <div
          className="p-3 border text-xs sm:text-sm font-semibold flex items-start gap-2"
          style={{
            background: "var(--info-bg)",
            borderColor: "var(--info-border)",
            color: "var(--info)",
          }}
        >
          <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* 手機觸控兩點校準畫布 */}
      {photoSrc && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold flex items-center gap-1">
              <Crosshair className="w-3.5 h-3.5" />
              {!leftPt
                ? `請點圖上左刻度 (${leftWn} cm⁻¹)`
                : !rightPt
                ? `請再點圖上右刻度 (${rightWn} cm⁻¹)`
                : "兩點定位完成（點圖可重設）"}
            </span>
            <button
              type="button"
              onClick={() => {
                setLeftPt(null);
                setRightPt(null);
                if (imgRef.current) redrawCanvas(imgRef.current, null, null, cropTop, cropBottom);
              }}
              className="codex-btn-outline !min-h-[40px] !py-1.5 !px-3 text-xs sm:text-sm"
            >
              <RotateCcw className="w-4 h-4" /> 重新點兩點
            </button>
          </div>
          <div
            className="border bg-neutral-100 dark:bg-neutral-900 p-1.5 overflow-x-auto"
            style={{ borderColor: "var(--border-strong)" }}
          >
            <canvas
              ref={canvasRef}
              onClick={handleCanvasTap}
              className="max-w-full h-auto mx-auto cursor-crosshair block touch-manipulation"
            />
          </div>
          {leftPt && rightPt && (
            <div className="grid grid-cols-2 gap-3 text-xs px-1">
              <label className="flex items-center gap-2">
                <span className="shrink-0">掃描上界</span>
                <input
                  type="range"
                  min={2}
                  max={45}
                  value={cropTop}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setCropTop(v);
                    const canvas = canvasRef.current;
                    const img = imgRef.current;
                    if (canvas && img) {
                      const ctx = canvas.getContext("2d");
                      if (ctx) ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                      const pts = extractCurveFromPhotoCanvas(canvas, leftPt, rightPt, v / 100, cropBottom / 100, leftWn, rightWn);
                      redrawCanvas(img, leftPt, rightPt, v, cropBottom);
                      if (pts.length > 10) runMatch(pts, `手機翻拍 (${leftWn}–${rightWn} cm⁻¹)`);
                    }
                  }}
                  className="w-full"
                />
              </label>
              <label className="flex items-center gap-2">
                <span className="shrink-0">掃描下界</span>
                <input
                  type="range"
                  min={55}
                  max={98}
                  value={cropBottom}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setCropBottom(v);
                    const canvas = canvasRef.current;
                    const img = imgRef.current;
                    if (canvas && img) {
                      const ctx = canvas.getContext("2d");
                      if (ctx) ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                      const pts = extractCurveFromPhotoCanvas(canvas, leftPt, rightPt, cropTop / 100, v / 100, leftWn, rightWn);
                      redrawCanvas(img, leftPt, rightPt, cropTop, v);
                      if (pts.length > 10) runMatch(pts, `手機翻拍 (${leftWn}–${rightWn} cm⁻¹)`);
                    }
                  }}
                  className="w-full"
                />
              </label>
            </div>
          )}
        </div>
      )}

      {/* === 未知寶石起手模式：最可能品項與一鍵進入專屬破關卡片 === */}
      {isUnknownMode && unknownCandidates.length > 0 && (
        <div className="space-y-3">
          <div className="text-sm font-bold flex items-center justify-between">
            <span>系統依 FTIR 光譜推判最可能寶石（請點選進入破關）</span>
            <span className="text-xs font-mono" style={{ color: "var(--muted)" }}>
              偵測 {detectedPeaks.length} 峰
            </span>
          </div>

          <div className="space-y-2.5">
            {unknownCandidates.map((cand, idx) => {
              const isDanger =
                cand.bestMatch.entry.nature === "treated" ||
                cand.bestMatch.entry.nature === "synthetic" ||
                cand.bestMatch.entry.nature === "simulant";
              return (
                <div
                  key={cand.gemCategory}
                  className="codex-card p-4 space-y-2.5"
                  style={{
                    borderLeft:
                      idx === 0
                        ? isDanger
                          ? "4px solid var(--danger)"
                          : "4px solid var(--text)"
                        : "4px solid var(--border-strong)",
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold">#{idx + 1}</span>
                        <span className="font-bold text-base">{cand.gemName}</span>
                        <span
                          className={`codex-badge !text-[11px] ${
                            isDanger ? "codex-badge-danger" : "codex-badge-success"
                          }`}
                        >
                          {cand.bestMatch.entry.treatmentLabel}
                        </span>
                      </div>
                      <div className="text-xs mt-1" style={{ color: "var(--muted)" }}>
                        最吻合圖譜：{cand.bestMatch.entry.code} {cand.bestMatch.entry.title}（波形吻合{" "}
                        {cand.bestMatch.similarityPct}%）
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xl font-bold font-mono">{cand.probabilityPct}%</div>
                      <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                        品項機率
                      </div>
                    </div>
                  </div>

                  {/* 機率橫條 */}
                  <div className="w-full h-1.5" style={{ background: "var(--surface-3)" }}>
                    <div
                      className="h-full"
                      style={{
                        width: `${cand.probabilityPct}%`,
                        background: isDanger ? "var(--danger)" : "var(--text)",
                      }}
                    />
                  </div>

                  <p className="text-xs leading-relaxed" style={{ color: "var(--text-soft)" }}>
                    {cand.nextStepHint}
                  </p>

                  {isDanger && (
                    <div
                      className="text-xs p-2 border flex items-start gap-1.5"
                      style={{
                        background: "var(--danger-bg)",
                        borderColor: "var(--danger-border)",
                        color: "var(--danger)",
                      }}
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{cand.bestMatch.entry.antiOversightWarning}</span>
                    </div>
                  )}

                  {onSelectUnknownCandidate && (
                    <button
                      type="button"
                      onClick={() => onSelectUnknownCandidate(cand, photoSrc)}
                      className={
                        idx === 0
                          ? "codex-btn-primary w-full min-h-11 text-sm"
                          : "codex-btn-outline w-full min-h-10 text-xs"
                      }
                    >
                      <span>
                        {cand.recommendedSopId
                          ? `選定「${cand.gemName}」並帶入此 FTIR 結果進入破關`
                          : `選定「${cand.gemName}」進入進階檢核`}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* === 單關 FTIR 比對結果清單 ＋ 疊圖預覽 === */}
      {matches.length > 0 && activeMatch && (
        <div className="space-y-3 pt-1">
          {!isUnknownMode && (
            <div className="space-y-2">
              <div className="text-xs font-bold" style={{ color: "var(--muted)" }}>
                最吻合本品項標準圖譜（點選疊圖，按「套用此判讀」直接完成本關）：
              </div>
              <div className="space-y-1.5">
                {matches.slice(0, 4).map((m, i) => {
                  const selected = m.entry.code === activeMatch.entry.code;
                  return (
                    <div
                      key={m.entry.code}
                      className="p-3 border space-y-2"
                      style={{
                        background: selected ? "var(--surface-2)" : "var(--surface)",
                        borderColor: selected ? "var(--text)" : "var(--border)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedCode(m.entry.code)}
                        className="w-full text-left flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-mono font-bold flex items-center gap-1.5 flex-wrap">
                            <span>#{i + 1} {m.entry.code} · {m.entry.treatmentLabel}</span>
                            {m.entry.sourceKind === "book190" && (
                              <span className="codex-badge codex-badge-info !text-[10px] !py-0">實拍圖譜</span>
                            )}
                          </div>
                          <div className="text-sm font-bold truncate">{m.entry.title}</div>
                        </div>
                        <span
                          className={`codex-badge font-mono font-bold shrink-0 ${
                            m.similarityPct >= 78
                              ? "codex-badge-success"
                              : m.similarityPct >= 60
                              ? "codex-badge-warn"
                              : ""
                          }`}
                        >
                          {m.similarityPct}%
                        </span>
                      </button>

                      {selected && onApplyMatchToStep && (
                        <button
                          type="button"
                          onClick={() => onApplyMatchToStep(m, photoSrc)}
                          className="codex-btn-primary w-full min-h-10 text-xs"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>套用此比對結果至本關（自動帶入證據並前往下一關）</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 實時疊圖 */}
          <div className="codex-panel p-2.5 sm:p-3 space-y-2">
            <div className="text-[11px] font-mono font-bold" style={{ color: "var(--muted)" }}>
              藍線＝實測曲線 ｜ 實線＝{activeMatch.entry.sourceKind === "book190" ? "190筆實拍圖譜" : "法典標準"} {activeMatch.entry.code}（{activeMatch.entry.title}）
            </div>
            <FtirChartViewer
              primary={activeMatch.entry}
              customCurve={userCurve}
              forcedRange={rangeBounds}
            />
            {activeMatch.entry.photoPath && (
              <div className="pt-2 border-t space-y-1.5" style={{ borderColor: "var(--border)" }}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold">📖 實拍原書圖譜（{activeMatch.entry.authoritySource}）</span>
                  <a
                    href={withBasePath(activeMatch.entry.photoPath)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-semibold"
                  >
                    另開大圖 ↗
                  </a>
                </div>
                <div className="overflow-hidden border bg-white" style={{ borderColor: "var(--border)" }}>
                  <img
                    src={withBasePath(activeMatch.entry.photoPath)}
                    alt={activeMatch.entry.title}
                    className="w-full max-h-[260px] object-contain mx-auto"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
