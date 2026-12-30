"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Camera,
  Upload,
  Activity,
  Microscope,
  ShieldCheck,
  Crosshair,
  RotateCcw,
  AlertTriangle,
  FileSpreadsheet,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";
import { parseSpectrumTextFile } from "@/lib/db";
import {
  extractCurveFromPhotoCanvas,
  matchCurveAgainstCodex,
  type DetectedPeak,
  type SpectrumMatchResult,
} from "@/lib/spectrum-matcher";
import {
  ALL_FTIR_SPECTRA,
  GEM_CATEGORY_LABELS,
  generateSyntheticFtirCurve,
} from "@/data/ftir-all";
import { inferEvidenceIdsFromFtirCode } from "@/lib/inclusion-analyzer";
import type { LotusVisualMatch } from "@/lib/lotus-vision-matcher";
import {
  createEmptyCase,
  loadActiveCase,
  saveActiveCase,
  type ActiveInspectionCase,
} from "@/lib/case-session";
import { FtirChartViewer } from "@/components/FtirChartViewer";
import { InclusionAutoMatcher } from "@/components/InclusionAutoMatcher";
import { withBasePath } from "@/lib/asset-path";
import type { GemCategoryId } from "@/types/codex";

type WorkbenchTab = "photo_calibrate" | "csv_auto" | "inclusion_visual";

function OfflineCompareWorkbenchInner() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const gemParam = searchParams.get("gem");
  const stepIdParam = searchParams.get("stepId");

  const initialTab: WorkbenchTab =
    tabParam === "inclusion"
      ? "inclusion_visual"
      : tabParam === "csv"
      ? "csv_auto"
      : "photo_calibrate";

  const [tab, setTab] = useState<WorkbenchTab>(initialTab);
  const [caseData, setCaseData] = useState<ActiveInspectionCase>(() => createEmptyCase());
  const caseRef = useRef<ActiveInspectionCase>(caseData);
  const instanceIdRef = useRef<string>(`analyze_${Math.random().toString(36).slice(2)}`);
  const [syncNotice, setSyncNotice] = useState<string>("");

  // === 共用光譜比對結果狀態（完全免 API Key，純瀏覽器本機演算法） ===
  const [specMode, setSpecMode] = useState<"transmittance" | "reflectance" | "absorbance">("transmittance");
  const [gemFilter, setGemFilter] = useState<string>(gemParam || "all");
  const [userCurve, setUserCurve] = useState<{ label: string; points: Array<[number, number]> } | null>(null);
  const [detectedPeaks, setDetectedPeaks] = useState<DetectedPeak[]>([]);
  const [matches, setMatches] = useState<SpectrumMatchResult[]>([]);
  const [selectedMatchCode, setSelectedMatchCode] = useState<string>("");
  const [rangeBounds, setRangeBounds] = useState<[number, number]>([4000, 2000]);
  const [statusMsg, setStatusMsg] = useState<string>("");

  // === 分頁 1：手機翻拍螢幕兩點校準狀態 ===
  const [photoSrc, setPhotoSrc] = useState<string | null>(null);
  const [leftWn, setLeftWn] = useState<number>(4000);
  const [rightWn, setRightWn] = useState<number>(2000);
  const [leftPt, setLeftPt] = useState<{ x: number; y: number } | null>(null);
  const [rightPt, setRightPt] = useState<{ x: number; y: number } | null>(null);
  const [cropTop, setCropTop] = useState<number>(8);
  const [cropBottom, setCropBottom] = useState<number>(86);
  const photoCanvasRef = useRef<HTMLCanvasElement>(null);
  const loadedImgRef = useRef<HTMLImageElement | null>(null);
  const camInputRef = useRef<HTMLInputElement>(null);
  const albumInputRef = useRef<HTMLInputElement>(null);

  // 載入與同步跨頁進行中鑑定案件
  useEffect(() => {
    const loaded = loadActiveCase();
    caseRef.current = loaded;
    setCaseData(loaded);
    if (!gemParam && loaded.gemCategory && loaded.gemCategory !== "all") {
      setGemFilter(loaded.gemCategory);
    }
    const onUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ caseData?: ActiveInspectionCase; sourceId?: string } | ActiveInspectionCase>).detail;
      if (!detail) return;
      if ("sourceId" in detail && detail.sourceId === instanceIdRef.current) return;
      const incoming = "caseData" in detail && detail.caseData ? detail.caseData : (detail as ActiveInspectionCase);
      caseRef.current = incoming;
      setCaseData(incoming);
    };
    window.addEventListener("codex:case-updated", onUpdated);
    return () => window.removeEventListener("codex:case-updated", onUpdated);
  }, [gemParam]);

  useEffect(() => {
    if (tabParam === "inclusion") setTab("inclusion_visual");
    else if (tabParam === "csv") setTab("csv_auto");
    else if (tabParam === "photo") setTab("photo_calibrate");
  }, [tabParam]);

  const updateCase = (updater: (prev: ActiveInspectionCase) => ActiveInspectionCase) => {
    const next = updater(caseRef.current);
    caseRef.current = next;
    setCaseData(next);
    saveActiveCase(next, instanceIdRef.current);
  };

  // 執行本機數學自動比對
  const runLocalMatch = (
    pts: Array<[number, number]>,
    label: string,
    modeOverride?: "transmittance" | "reflectance" | "absorbance",
    gemOverride?: string
  ) => {
    const activeMode = modeOverride ?? specMode;
    const activeGem = gemOverride ?? gemFilter;
    const res = matchCurveAgainstCodex(pts, activeMode, activeGem);
    setUserCurve({ label, points: pts });
    setDetectedPeaks(res.detectedPeaks);
    setMatches(res.matches);
    setRangeBounds([Math.min(6000, Math.max(1600, res.maxWn)), Math.max(400, res.minWn)]);
    setSyncNotice("");
    if (res.matches.length > 0) {
      setSelectedMatchCode(res.matches[0].entry.code);
      setStatusMsg(
        `本機自動比對完成（免 API Key）：共偵測 ${res.detectedPeaks.length} 個顯著峰位，最高吻合 ${res.matches[0].entry.code}（${res.matches[0].similarityPct}%）`
      );
    } else {
      setStatusMsg("無法匹配到相符波段，請確認穿透／反射模式或波數範圍設定。");
    }
  };

  // 將 FTIR 比對結果一鍵回寫到進行中案件（自動連動一路檢查 SOP 與包裹體判讀！）
  const syncFtirToActiveCase = (matchItem: SpectrumMatchResult) => {
    const entry = matchItem.entry;
    const inferredSignals = inferEvidenceIdsFromFtirCode(entry.code);
    const isDanger =
      entry.nature === "treated" || entry.nature === "synthetic" || entry.nature === "simulant";

    updateCase((prev) => {
      const mergedSignals = Array.from(new Set([...prev.instrumentSignals, ...inferredSignals]));
      const nextStepDecisions = { ...prev.stepDecisions };
      const nextStepNotes = { ...prev.stepNotes };
      const nextStepFtir = { ...prev.stepFtirMatch };
      const nextStepPhotos = { ...prev.stepPhotos };

      if (stepIdParam) {
        nextStepDecisions[stepIdParam] = isDanger
          ? "redflag"
          : entry.code === "DIA-T08" || entry.code === "DIA-T05"
          ? "need_retest"
          : "pass";
        nextStepNotes[stepIdParam] = `FTIR 翻拍/檔案比對：${entry.code} ${entry.title}（吻合 ${matchItem.similarityPct}%｜${entry.treatmentLabel}）`;
        nextStepFtir[stepIdParam] = {
          code: entry.code,
          title: entry.title,
          similarityPct: matchItem.similarityPct,
        };
        if (photoSrc) nextStepPhotos[stepIdParam] = photoSrc;
      }

      return {
        ...prev,
        gemCategory: entry.gemCategory,
        instrumentSignals: mergedSignals,
        stepDecisions: nextStepDecisions,
        stepNotes: nextStepNotes,
        stepFtirMatch: nextStepFtir,
        stepPhotos: nextStepPhotos,
      };
    });

    setSyncNotice(
      `已將 ${entry.code}（${entry.treatmentLabel}）與對應儀器證據同步至本案！切換到「包裹體自動判讀」或「一路檢核 SOP」會立即套用此結果。`
    );
  };

  // 重繪翻拍照片與校準標記到 Canvas
  const redrawPhotoCanvas = (
    img: HTMLImageElement,
    lp: { x: number; y: number } | null,
    rp: { x: number; y: number } | null,
    topPct: number,
    botPct: number
  ) => {
    const canvas = photoCanvasRef.current;
    if (!canvas) return;
    const maxW = 760;
    const scale = Math.min(1, maxW / img.naturalWidth);
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const yT = (canvas.height * topPct) / 100;
    const yB = (canvas.height * botPct) / 100;
    ctx.strokeStyle = "rgba(37, 99, 235, 0.8)";
    ctx.lineWidth = 1.5;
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
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lp.x, 0);
      ctx.lineTo(lp.x, canvas.height);
      ctx.stroke();
      ctx.fillStyle = "#dc2626";
      ctx.fillRect(lp.x + 4, 8, 92, 20);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px sans-serif";
      ctx.fillText(`左 ${leftWn} cm⁻¹`, lp.x + 10, 22);
    }
    if (rp) {
      ctx.strokeStyle = "#16a34a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rp.x, 0);
      ctx.lineTo(rp.x, canvas.height);
      ctx.stroke();
      ctx.fillStyle = "#16a34a";
      ctx.fillRect(Math.max(4, rp.x - 98), 8, 94, 20);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px sans-serif";
      ctx.fillText(`右 ${rightWn} cm⁻¹`, Math.max(10, rp.x - 92), 22);
    }
  };

  const handlePhotoUpload = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      setPhotoSrc(dataUrl);
      setLeftPt(null);
      setRightPt(null);
      setMatches([]);
      setUserCurve(null);
      setStatusMsg("照片已載入！請在下方照片上依序點擊「第 1 點：左邊刻度線」與「第 2 點：右邊刻度線」即可自動抽曲線比對。");
      const img = new Image();
      img.onload = () => {
        loadedImgRef.current = img;
        redrawPhotoCanvas(img, null, null, cropTop, cropBottom);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = photoCanvasRef.current;
    const img = loadedImgRef.current;
    if (!canvas || !img) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * canvas.width);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * canvas.height);

    if (!leftPt) {
      const lp = { x, y };
      setLeftPt(lp);
      redrawPhotoCanvas(img, lp, rightPt, cropTop, cropBottom);
      setStatusMsg(`已定位左刻度 (${leftWn} cm⁻¹)，請再點擊右刻度 (${rightWn} cm⁻¹)！`);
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
      redrawPhotoCanvas(img, leftPt, rp, cropTop, cropBottom);
      if (pts.length > 10) {
        runLocalMatch(pts, `翻拍自動抽取 (${leftWn}–${rightWn} cm⁻¹)`);
      } else {
        setStatusMsg("曲線萃取失敗，請重新點選左右邊界。");
      }
    } else {
      const lp = { x, y };
      setLeftPt(lp);
      setRightPt(null);
      redrawPhotoCanvas(img, lp, null, cropTop, cropBottom);
      setStatusMsg(`已重新定位左刻度 (${leftWn} cm⁻¹)，請點擊右刻度 (${rightWn} cm⁻¹)。`);
    }
  };

  const reExtractPhotoCurve = (nextTop = cropTop, nextBot = cropBottom) => {
    const canvas = photoCanvasRef.current;
    const img = loadedImgRef.current;
    if (!canvas || !img) return;
    if (!leftPt || !rightPt) {
      redrawPhotoCanvas(img, leftPt, rightPt, nextTop, nextBot);
      return;
    }
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const pts = extractCurveFromPhotoCanvas(
      canvas,
      leftPt,
      rightPt,
      nextTop / 100,
      nextBot / 100,
      leftWn,
      rightWn
    );
    redrawPhotoCanvas(img, leftPt, rightPt, nextTop, nextBot);
    if (pts.length > 10) {
      runLocalMatch(pts, `翻拍自動抽取 (${leftWn}–${rightWn} cm⁻¹)`);
    }
  };

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const pts = parseSpectrumTextFile(await f.text());
    if (pts.length < 10) {
      setStatusMsg("檔案格式無法辨識：請確認為兩欄數值（波數, 強度）之 .csv / .txt / .dpt 檔案。");
      return;
    }
    runLocalMatch(pts, f.name);
    e.target.value = "";
  };

  const loadDemoSample = (
    code: string,
    demoLabel: string,
    minW: number,
    maxW: number,
    m: "transmittance" | "reflectance"
  ) => {
    const entry = ALL_FTIR_SPECTRA.find((s) => s.code === code);
    if (!entry) return;
    setSpecMode(m);
    const pts = generateSyntheticFtirCurve(entry, {
      minWavenumber: minW,
      maxWavenumber: maxW,
      step: 6,
      yAxisMode: m,
    }).map((p): [number, number] => [p.x, p.y]);
    runLocalMatch(pts, demoLabel, m, "all");
  };

  const activeMatchObj =
    matches.find((m) => m.entry.code === selectedMatchCode) || matches[0] || null;
  const activeMatchEntry = activeMatchObj?.entry || null;

  const handleAdoptInclusionFromAnalyze = (match: LotusVisualMatch) => {
    updateCase((prev) => ({
      ...prev,
      adoptedInclusionId: match.item.id,
    }));
  };

  return (
    <div className="space-y-5">
      {/* 頁首：明確標示全分店 100% 免 API Key 開箱即用 */}
      <section className="codex-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="codex-badge codex-badge-success">100% 免 API Key · 全分店開箱即用</span>
              <span className="codex-badge">純本機演算法 · 與「一路檢核 SOP」即時連動</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold">
              光譜自動比對 ＆ 顯微包裹體自動判讀工作台
            </h1>
            <p className="text-sm mt-0.5" style={{ color: "var(--muted)" }}>
              所有分店鑑定師點開即用、零金鑰成本：支援翻拍光譜自動抽曲線、儀器檔抓峰，以及顯微照片上傳後「結合寶石品項與前段儀器狀態」自動排行最可能選項！
            </p>
          </div>
          {stepIdParam && (
            <Link href="/checklist" className="codex-btn-outline text-xs">
              ← 返回一路檢核 SOP
            </Link>
          )}
        </div>

        {/* 三大免 Key 工作台切換 */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setTab("photo_calibrate")}
            className={
              tab === "photo_calibrate"
                ? "codex-btn-primary py-2.5 text-sm"
                : "codex-btn-outline py-2.5 text-sm"
            }
          >
            <Camera className="w-4 h-4" />
            <span>1. 手機翻拍光譜兩點自動比對</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("csv_auto")}
            className={
              tab === "csv_auto"
                ? "codex-btn-primary py-2.5 text-sm"
                : "codex-btn-outline py-2.5 text-sm"
            }
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>2. 儀器檔 (.csv/.txt/.dpt) 自動抓峰</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("inclusion_visual")}
            className={
              tab === "inclusion_visual"
                ? "codex-btn-primary py-2.5 text-sm"
                : "codex-btn-outline py-2.5 text-sm"
            }
          >
            <Microscope className="w-4 h-4" />
            <span>3. 顯微包裹體拍照自動判讀</span>
          </button>
        </div>
      </section>

      {/* ==================== 分頁 1 & 2：光譜自動比對 ==================== */}
      {tab !== "inclusion_visual" && (
        <div className="space-y-5">
          <section className="codex-card p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1" style={{ color: "var(--muted)" }}>
                  圖譜模式
                </label>
                <select
                  value={specMode}
                  onChange={(e) => {
                    const m = e.target.value as "transmittance" | "reflectance" | "absorbance";
                    setSpecMode(m);
                    if (m === "reflectance") {
                      setLeftWn(1600);
                      setRightWn(400);
                    } else {
                      setLeftWn(4000);
                      setRightWn(2000);
                    }
                    if (userCurve) runLocalMatch(userCurve.points, userCurve.label, m, gemFilter);
                  }}
                  className="codex-select text-sm"
                >
                  <option value="transmittance">FTIR 穿透（%T，吸收峰向下）</option>
                  <option value="reflectance">FTIR 反射 / DRIFTS（%R，特徵峰向上）</option>
                  <option value="absorbance">FTIR 吸光度（Abs，吸收峰向上）</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1" style={{ color: "var(--muted)" }}>
                  比對寶石範圍（預設全 364 筆自動找）
                </label>
                <select
                  value={gemFilter}
                  onChange={(e) => {
                    setGemFilter(e.target.value);
                    if (userCurve) runLocalMatch(userCurve.points, userCurve.label, specMode, e.target.value);
                  }}
                  className="codex-select text-sm"
                >
                  <option value="all">全部 364 筆自動比對（含 190 張實拍圖譜）</option>
                  {(Object.keys(GEM_CATEGORY_LABELS) as GemCategoryId[]).map((k) => (
                    <option key={k} value={k}>
                      {GEM_CATEGORY_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
              {tab === "photo_calibrate" ? (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-bold mb-1" style={{ color: "var(--muted)" }}>
                      左刻度波數 (cm⁻¹)
                    </label>
                    <input
                      type="number"
                      value={leftWn}
                      onChange={(e) => setLeftWn(Number(e.target.value))}
                      className="codex-input text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1" style={{ color: "var(--muted)" }}>
                      右刻度波數 (cm⁻¹)
                    </label>
                    <input
                      type="number"
                      value={rightWn}
                      onChange={(e) => setRightWn(Number(e.target.value))}
                      className="codex-input text-sm font-mono"
                    />
                  </div>
                </div>
              ) : (
                <div className="flex items-end">
                  <label className="codex-btn-primary w-full py-2.5 cursor-pointer text-sm">
                    <Upload className="w-4 h-4" />
                    <span>選擇儀器檔案 (.csv / .txt / .dpt)</span>
                    <input type="file" accept=".csv,.txt,.dpt,.asc" onChange={handleCsvFile} className="hidden" />
                  </label>
                </div>
              )}
            </div>

            {tab === "photo_calibrate" && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={camInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                    className="hidden"
                  />
                  <input
                    ref={albumInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                    className="hidden"
                  />
                  <button type="button" onClick={() => camInputRef.current?.click()} className="codex-btn-primary text-xs">
                    <Camera className="w-4 h-4" /> 手機直接拍儀器螢幕
                  </button>
                  <button type="button" onClick={() => albumInputRef.current?.click()} className="codex-btn-outline text-xs">
                    <Upload className="w-4 h-4" /> 上傳光譜圖／截圖
                  </button>
                  <span className="text-xs ml-1" style={{ color: "var(--muted)" }}>
                    快捷刻度：
                  </span>
                  {[
                    [4000, 2000],
                    [6000, 1000],
                    [4000, 1000],
                    [1600, 400],
                  ].map(([l, r]) => (
                    <button
                      key={`${l}-${r}`}
                      type="button"
                      onClick={() => {
                        setLeftWn(l);
                        setRightWn(r);
                        if (r === 400) setSpecMode("reflectance");
                      }}
                      className="codex-btn-outline !py-1 !px-2 text-xs font-mono"
                    >
                      {l}→{r}
                    </button>
                  ))}
                </div>

                {photoSrc ? (
                  <div className="space-y-2.5">
                    <div className="codex-panel p-2.5 flex flex-wrap items-center gap-4 text-xs">
                      <span className="font-bold flex items-center gap-1">
                        <Crosshair className="w-3.5 h-3.5" />
                        請點擊照片中的左刻度（紅線）與右刻度（綠線）
                      </span>
                      <label className="flex items-center gap-1.5">
                        <span>掃描上界</span>
                        <input
                          type="range"
                          min={2}
                          max={45}
                          value={cropTop}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            setCropTop(v);
                            reExtractPhotoCurve(v, cropBottom);
                          }}
                        />
                      </label>
                      <label className="flex items-center gap-1.5">
                        <span>掃描下界</span>
                        <input
                          type="range"
                          min={55}
                          max={98}
                          value={cropBottom}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            setCropBottom(v);
                            reExtractPhotoCurve(cropTop, v);
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setLeftPt(null);
                          setRightPt(null);
                          if (loadedImgRef.current) {
                            redrawPhotoCanvas(loadedImgRef.current, null, null, cropTop, cropBottom);
                          }
                        }}
                        className="codex-btn-outline !py-0.5 !px-2 text-xs ml-auto"
                      >
                        <RotateCcw className="w-3 h-3" /> 重點兩點
                      </button>
                    </div>

                    <div className="border overflow-x-auto bg-neutral-100 dark:bg-neutral-900 p-2 text-center" style={{ borderColor: "var(--border-strong)" }}>
                      <canvas
                        ref={photoCanvasRef}
                        onClick={handleCanvasClick}
                        className="max-w-full h-auto mx-auto cursor-crosshair block"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="border border-dashed p-6 text-center space-y-2" style={{ borderColor: "var(--border-strong)" }}>
                    <div className="text-sm font-bold">上傳一張儀器螢幕照或電腦截圖</div>
                    <p className="text-xs" style={{ color: "var(--muted)" }}>
                      上傳照片 → 點左刻度（如 4000）→ 點右刻度（如 2000）→ 0.1 秒抽出曲線跟 364 筆光譜（含 190 張實拍圖譜）比對，還可一鍵把比對結果帶進一路檢核與顯微包裹體判讀！
                    </p>
                  </div>
                )}
              </div>
            )}

            {tab === "csv_auto" && (
              <div className="codex-panel p-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold">手邊暫無儀器檔？一鍵載入實測樣本測試自動抓峰比對：</span>
                <button
                  type="button"
                  onClick={() => loadDemoSample("JAD-T03", "範例：翡翠 B 貨實測檔 (4000-2000)", 2000, 4000, "transmittance")}
                  className="codex-btn-outline !py-1 !px-2.5 text-xs"
                >
                  試測：翡翠 B 貨環氧
                </button>
                <button
                  type="button"
                  onClick={() => loadDemoSample("COR-T05", "範例：有燒紅寶 3309 系列實測檔", 1500, 4000, "transmittance")}
                  className="codex-btn-outline !py-1 !px-2.5 text-xs"
                >
                  試測：有燒剛玉 3309
                </button>
                <button
                  type="button"
                  onClick={() => loadDemoSample("DIA-T09", "範例：輻照退火彩鑽 H1b/H1c", 1000, 6000, "transmittance")}
                  className="codex-btn-outline !py-1 !px-2.5 text-xs"
                >
                  試測：輻照退火彩鑽
                </button>
                <button
                  type="button"
                  onClick={() => loadDemoSample("JAD-R01", "範例：硬玉反射指紋區 (1600-400)", 400, 1600, "reflectance")}
                  className="codex-btn-outline !py-1 !px-2.5 text-xs"
                >
                  試測：硬玉反射指紋區
                </button>
              </div>
            )}

            {statusMsg && (
              <div className="text-sm font-semibold" style={{ color: "var(--info)" }}>
                {statusMsg}
              </div>
            )}
          </section>

          {matches.length > 0 && activeMatchEntry && activeMatchObj && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <aside className="lg:col-span-5 codex-card overflow-hidden">
                <div
                  className="px-4 py-2.5 border-b text-xs font-bold flex items-center justify-between"
                  style={{ background: "var(--surface-2)", borderColor: "var(--border)" }}
                >
                  <span>相似度排行 Top {matches.length}（點選立即疊圖）</span>
                  {detectedPeaks.length > 0 && (
                    <span className="font-mono">自動抓出 {detectedPeaks.length} 峰</span>
                  )}
                </div>

                {detectedPeaks.length > 0 && (
                  <div className="px-3.5 py-2 border-b text-xs flex flex-wrap gap-1" style={{ borderColor: "var(--border)" }}>
                    <span style={{ color: "var(--muted)" }}>偵測波峰：</span>
                    {detectedPeaks.map((p) => (
                      <span key={p.wavenumber} className="codex-badge font-mono !text-[11px] !py-0">
                        {p.wavenumber}
                      </span>
                    ))}
                  </div>
                )}

                <div className="divide-y" style={{ borderColor: "var(--border)" }}>
                  {matches.map((m, idx) => {
                    const active = m.entry.code === activeMatchEntry.code;
                    return (
                      <button
                        key={m.entry.code}
                        type="button"
                        onClick={() => setSelectedMatchCode(m.entry.code)}
                        className="w-full text-left p-3.5 space-y-1 transition-colors"
                        style={{
                          background: active ? "var(--surface-2)" : "var(--surface)",
                          borderLeft: active ? "3px solid var(--text)" : "3px solid transparent",
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-bold text-xs">#{idx + 1} {m.entry.code}</span>
                            <span className="codex-badge !text-[11px] !py-0">{m.entry.gemName}</span>
                            {m.entry.sourceKind === "book190" && (
                              <span className="codex-badge codex-badge-info !text-[10.5px] !py-0">實拍圖譜</span>
                            )}
                          </div>
                          <span
                            className={`codex-badge font-mono font-bold ${
                              m.similarityPct >= 80
                                ? "codex-badge-success"
                                : m.similarityPct >= 62
                                ? "codex-badge-warn"
                                : ""
                            }`}
                          >
                            吻合 {m.similarityPct}%
                          </span>
                        </div>
                        <div className="font-bold text-sm">{m.entry.title}</div>
                        <div className="text-xs" style={{ color: "var(--muted)" }}>
                          {m.entry.treatmentLabel} ｜ 峰餘弦={m.peakCosine ?? "-"} ｜ F1={m.peakScore} ｜ r={m.correlation}
                          {m.matchedWavenumbers.length > 0 && ` ｜ 命中：${m.matchedWavenumbers.join(", ")}`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </aside>

              <section className="order-1 lg:order-2 lg:col-span-7 codex-card p-3.5 sm:p-5 space-y-3.5 sm:space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono font-bold" style={{ color: "var(--muted)" }}>
                      藍線＝您上傳／抽取的曲線 ｜ 實線＝{activeMatchEntry.sourceKind === "book190" ? "190筆實拍圖譜" : "法典權威標準"} {activeMatchEntry.code}
                    </div>
                    <h2 className="text-lg font-bold mt-0.5">{activeMatchEntry.title}</h2>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => syncFtirToActiveCase(activeMatchObj)}
                      className="codex-btn-primary text-xs"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> 同步此結果至本案（帶入包裹體判讀）
                    </button>
                    <Link
                      href={activeMatchEntry.bookNo ? `/ftir?bookNo=${activeMatchEntry.bookNo}` : `/ftir?code=${activeMatchEntry.code}`}
                      className="codex-btn-outline text-xs"
                    >
                      <Activity className="w-3.5 h-3.5" /> {activeMatchEntry.bookNo ? "開啟實拍原圖" : "單圖深研"}
                    </Link>
                  </div>
                </div>

                {activeMatchEntry.photoPath && (
                  <div className="p-3 border space-y-2" style={{ borderColor: "var(--border)", background: "var(--surface-2)" }}>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold">📖 實拍原書圖譜對照（{activeMatchEntry.authoritySource}）</span>
                      <a
                        href={withBasePath(activeMatchEntry.photoPath)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline font-semibold"
                      >
                        另開大圖 ↗
                      </a>
                    </div>
                    <div className="overflow-hidden border bg-white" style={{ borderColor: "var(--border)" }}>
                      <img
                        src={withBasePath(activeMatchEntry.photoPath)}
                        alt={activeMatchEntry.title}
                        className="w-full max-h-[340px] object-contain mx-auto"
                      />
                    </div>
                  </div>
                )}

                {syncNotice && (
                  <div
                    className="p-3 border text-xs flex flex-wrap items-center justify-between gap-2"
                    style={{ background: "var(--success-bg)", borderColor: "var(--success-border)", color: "var(--success)" }}
                  >
                    <span className="font-bold">{syncNotice}</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setTab("inclusion_visual")}
                        className="underline font-bold inline-flex items-center gap-0.5"
                      >
                        下一步：拍顯微包裹體 <ArrowRight className="w-3 h-3" />
                      </button>
                      <Link href="/checklist" className="underline font-bold">
                        回一路檢核 SOP →
                      </Link>
                    </div>
                  </div>
                )}

                <FtirChartViewer
                  primary={activeMatchEntry}
                  customCurve={userCurve}
                  forcedRange={rangeBounds}
                  forcedYMode={specMode}
                  highlightWavenumbers={detectedPeaks.map((p) => p.wavenumber)}
                />

                <div className="codex-panel p-3.5 text-sm leading-relaxed">
                  <strong>判讀要點：</strong> {activeMatchEntry.interpretation}
                </div>

                <div
                  className="p-3.5 border space-y-1.5 text-sm"
                  style={{ background: "var(--danger-bg)", borderColor: "var(--danger-border)" }}
                >
                  <div className="flex items-center justify-between gap-2 font-bold" style={{ color: "var(--danger)" }}>
                    <span className="inline-flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4" /> 必查防漏警示（切勿單憑光譜放行）
                    </span>
                    <Link href="/checklist" className="text-xs underline">
                      進入一路檢核 SOP →
                    </Link>
                  </div>
                  <p style={{ color: "var(--text)" }}>{activeMatchEntry.antiOversightWarning}</p>
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {/* ==================== 分頁 3：顯微包裹體拍照自動判讀（結合寶石與前段儀器狀態，100% 免 API Key） ==================== */}
      {tab === "inclusion_visual" && (
        <InclusionAutoMatcher
          gemCategory={caseData.gemCategory}
          onGemCategoryChange={(cat) =>
            updateCase((prev) => ({ ...prev, gemCategory: cat }))
          }
          gemFreeText={caseData.gemFreeText}
          onGemFreeTextChange={(val) =>
            updateCase((prev) => ({ ...prev, gemFreeText: val }))
          }
          instrumentSignals={caseData.instrumentSignals}
          onToggleInstrumentSignal={(sigId) =>
            updateCase((prev) => ({
              ...prev,
              instrumentSignals: prev.instrumentSignals.includes(sigId)
                ? prev.instrumentSignals.filter((x) => x !== sigId)
                : [...prev.instrumentSignals, sigId],
            }))
          }
          onClearInstrumentSignals={() =>
            updateCase((prev) => ({
              ...prev,
              instrumentSignals: [],
            }))
          }
          photoDataUrls={caseData.inclusionPhotos}
          onPhotosChange={(urls) =>
            updateCase((prev) => ({
              ...prev,
              inclusionPhotos: urls,
              inclusionPhoto: urls[0] || null,
            }))
          }
          adoptedInclusionId={caseData.adoptedInclusionId}
          onAdoptLotusMatch={handleAdoptInclusionFromAnalyze}
        />
      )}
    </div>
  );
}

export default function OfflineCompareWorkbenchPage() {
  return (
    <Suspense fallback={<div className="codex-card p-6 text-sm">載入光譜與包裹體自動判讀工作台中...</div>}>
      <OfflineCompareWorkbenchInner />
    </Suspense>
  );
}
