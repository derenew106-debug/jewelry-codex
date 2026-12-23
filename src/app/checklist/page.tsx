"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  RotateCcw,
  Copy,
  Activity,
  Camera,
  Upload,
  FileSpreadsheet,
  Microscope,
  Printer,
  Trash2,
  Eye,
  X,
  ChevronDown,
  ChevronUp,
  BookOpen,
} from "lucide-react";
import { ANTI_OVERSIGHT_SOPS } from "@/data/sops";
import { parseSpectrumTextFile } from "@/lib/db";
import { matchCurveAgainstCodex } from "@/lib/spectrum-matcher";
import {
  inferEvidenceIdsFromFtirCode,
  INSTRUMENT_EVIDENCE_ITEMS,
  SOP_STEP_QUICK_SIGNALS,
} from "@/lib/inclusion-analyzer";
import type { LotusVisualMatch } from "@/lib/lotus-vision-matcher";
import {
  compressImageFileToDataUrl,
  createEmptyCase,
  loadActiveCase,
  saveActiveCase,
  sopIdToGemCategory,
  type ActiveInspectionCase,
  type StepDecision,
} from "@/lib/case-session";
import { InclusionAutoMatcher } from "@/components/InclusionAutoMatcher";
import { SignalSpectrumCard } from "@/components/SignalSpectrumCard";
import { BranchSelectorBar } from "@/components/BranchSelectorBar";
import { buildBranchAwareSop } from "@/lib/branch-profiles";
import { loadCodexSettings, saveCodexSettings } from "@/lib/settings";
import type { BranchId, GemCategoryId } from "@/types/codex";

function ChecklistInner() {
  const searchParams = useSearchParams();
  const sopFromUrl = searchParams.get("sop");

  const [caseData, setCaseData] = useState<ActiveInspectionCase>(() =>
    createEmptyCase(sopFromUrl || ANTI_OVERSIGHT_SOPS[0].id)
  );
  const caseRef = useRef<ActiveInspectionCase>(caseData);
  const instanceIdRef = useRef<string>(`checklist_${Math.random().toString(36).slice(2)}`);
  const [hydrated, setHydrated] = useState(false);
  const [branchId, setBranchId] = useState<BranchId>("yanji");
  const [copied, setCopied] = useState(false);
  const [stepFeedback, setStepFeedback] = useState<Record<string, string>>({});
  const [lightboxPhoto, setLightboxPhoto] = useState<{ title: string; src: string } | null>(null);
  const [showMicroMatcher, setShowMicroMatcher] = useState<boolean>(true);
  /** SOP 最外層預設收合（僅顯示儀器名稱），點選該步驟才展開顯示可能結果與圖譜 */
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({});
  /** 每一關之「如何檢測／通過標準／紅旗警訊」三欄預設收合，點選才展開 */
  const [expandedGuides, setExpandedGuides] = useState<Record<string, boolean>>({});

  const toggleStep = (stepId: string) => {
    setExpandedSteps((prev) => ({ ...prev, [stepId]: !prev[stepId] }));
  };

  const toggleGuide = (stepId: string) => {
    setExpandedGuides((prev) => ({ ...prev, [stepId]: !prev[stepId] }));
  };

  /** 將資料中的 **粗體** 語法渲染為實際粗體，避免出現裸星號 */
  const renderFormattedText = (text: string) => {
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, idx) =>
      part.startsWith("**") && part.endsWith("**") ? (
        <strong key={idx}>{part.slice(2, -2)}</strong>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      )
    );
  };

  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const camInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const stepArticleRefs = useRef<Record<string, HTMLElement | null>>({});

  // 載入本機進行中案件與分店設定（跨頁同步）
  useEffect(() => {
    setBranchId(loadCodexSettings().branchId || "yanji");
    const onSettings = () => setBranchId(loadCodexSettings().branchId || "yanji");
    window.addEventListener("codex:settings-updated", onSettings);

    const loaded = loadActiveCase();
    if (sopFromUrl && ANTI_OVERSIGHT_SOPS.some((s) => s.id === sopFromUrl) && loaded.activeSopId !== sopFromUrl) {
      const updated: ActiveInspectionCase = {
        ...loaded,
        activeSopId: sopFromUrl,
        gemCategory: sopIdToGemCategory(sopFromUrl),
      };
      caseRef.current = updated;
      setCaseData(updated);
      saveActiveCase(updated, instanceIdRef.current);
    } else {
      caseRef.current = loaded;
      setCaseData(loaded);
    }
    setHydrated(true);

    const onUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ caseData?: ActiveInspectionCase; sourceId?: string } | ActiveInspectionCase>).detail;
      if (!detail) return;
      if ("sourceId" in detail && detail.sourceId === instanceIdRef.current) return;
      const incoming = "caseData" in detail && detail.caseData ? detail.caseData : (detail as ActiveInspectionCase);
      caseRef.current = incoming;
      setCaseData(incoming);
    };
    window.addEventListener("codex:case-updated", onUpdated);
    return () => {
      window.removeEventListener("codex:case-updated", onUpdated);
      window.removeEventListener("codex:settings-updated", onSettings);
    };
  }, [sopFromUrl]);

  const handleBranchChange = (nextBranch: BranchId) => {
    setBranchId(nextBranch);
    const cur = loadCodexSettings();
    saveCodexSettings({ ...cur, branchId: nextBranch });
  };

  const updateCase = (updater: (prev: ActiveInspectionCase) => ActiveInspectionCase) => {
    const next = updater(caseRef.current);
    caseRef.current = next;
    setCaseData(next);
    saveActiveCase(next, instanceIdRef.current);
  };

  const baseSop =
    ANTI_OVERSIGHT_SOPS.find((s) => s.id === caseData.activeSopId) || ANTI_OVERSIGHT_SOPS[0];
  const { sop, branch, plan } = useMemo(
    () => buildBranchAwareSop(baseSop, branchId),
    [baseSop, branchId]
  );

  const stats = useMemo(() => {
    let pass = 0;
    let redflag = 0;
    let retest = 0;
    let pending = 0;
    let photoCount = 0;
    for (const st of sop.steps) {
      const d = caseData.stepDecisions[st.id] || "pending";
      if (d === "pass") pass++;
      else if (d === "redflag") redflag++;
      else if (d === "need_retest") retest++;
      else pending++;
      if (caseData.stepPhotos[st.id]) photoCount++;
    }
    photoCount += caseData.inclusionPhotos.length;
    const allCleared = pass === sop.steps.length && redflag === 0 && retest === 0;
    return { pass, redflag, retest, pending, total: sop.steps.length, allCleared, photoCount };
  }, [sop, caseData]);

  const signalMap = useMemo(
    () => new Map(INSTRUMENT_EVIDENCE_ITEMS.map((item) => [item.id, item])),
    []
  );

  /** 自動展開並溫和捲動到下一個 SOP 步驟（不強關當前步驟，方便補拍照片或多選） */
  const autoExpandNextStep = (currentStepId: string) => {
    const idx = sop.steps.findIndex((s) => s.id === currentStepId);
    if (idx < 0 || idx >= sop.steps.length - 1) return;
    const nextStep = sop.steps[idx + 1];
    setExpandedSteps((prev) => ({ ...prev, [nextStep.id]: true }));
    window.setTimeout(() => {
      stepArticleRefs.current[nextStep.id]?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }, 180);
  };

  const setStepState = (stepId: string, state: StepDecision) => {
    updateCase((prev) => ({
      ...prev,
      stepDecisions: { ...prev.stepDecisions, [stepId]: state },
    }));
    if (state !== "pending") {
      autoExpandNextStep(stepId);
    }
  };

  // 本關快選實測證據標籤：勾選與取消皆同步更新備註文字、跨關證據與本關狀態；新勾選時自動展開下一關！
  const toggleStepSignal = (stepId: string, signalId: string) => {
    const meta = signalMap.get(signalId);
    const wasSelected = caseData.instrumentSignals.includes(signalId);
    updateCase((prev) => {
      const exists = prev.instrumentSignals.includes(signalId);
      const nextSignals = exists
        ? prev.instrumentSignals.filter((x) => x !== signalId)
        : [...prev.instrumentSignals, signalId];

      // 依本關目前仍勾選之快選標籤同步重算狀態（全部取消時自動回復未檢）
      const stepQuickIds = SOP_STEP_QUICK_SIGNALS[stepId] || [];
      const activeStepMetas = stepQuickIds
        .filter((id) => nextSignals.includes(id))
        .map((id) => signalMap.get(id))
        .filter((m): m is NonNullable<typeof m> => Boolean(m));

      let nextDecision: StepDecision = "pending";
      if (activeStepMetas.some((m) => m.severity === "redflag")) {
        nextDecision = "redflag";
      } else if (activeStepMetas.some((m) => m.severity === "warn")) {
        nextDecision = "need_retest";
      } else if (activeStepMetas.some((m) => m.severity === "pass")) {
        nextDecision = "pass";
      }

      // 備註欄：勾選時帶入，取消時自動移除該標籤（同時保留鑑定師手打的其他文字）
      const curNote = prev.stepNotes[stepId] || "";
      let nextNote = curNote;
      if (meta) {
        const segs = curNote
          .split("；")
          .map((s) => s.trim())
          .filter(Boolean);
        if (exists) {
          const filtered = segs.filter((s) => s !== meta.label);
          nextNote =
            filtered.length !== segs.length
              ? filtered.join("；")
              : curNote
                  .replace(meta.label, "")
                  .replace(/；{2,}/g, "；")
                  .replace(/^；|；$/g, "")
                  .trim();
        } else if (!segs.includes(meta.label)) {
          nextNote = [...segs, meta.label].join("；");
        }
      }

      return {
        ...prev,
        instrumentSignals: nextSignals,
        stepDecisions: { ...prev.stepDecisions, [stepId]: nextDecision },
        stepNotes: { ...prev.stepNotes, [stepId]: nextNote },
      };
    });

    if (!wasSelected) {
      autoExpandNextStep(stepId);
    }
  };

  // 每一關直接手機拍照／上傳儀器螢幕照
  const handleStepPhoto = async (stepId: string, file?: File) => {
    if (!file) return;
    const dataUrl = await compressImageFileToDataUrl(file, 900, 0.8);
    updateCase((prev) => ({
      ...prev,
      stepPhotos: { ...prev.stepPhotos, [stepId]: dataUrl },
    }));
    setStepFeedback((prev) => ({
      ...prev,
      [stepId]: "已留存本關實測螢幕照（已自動附帶進案件紀錄與列印單）！",
    }));
  };

  // FTIR 關卡專屬：直接在此關上傳儀器 .csv/.txt/.dpt 秒算 98 張法典吻合並自動帶入證據
  const handleStepCsvMatch = async (
    stepId: string,
    instrument: string,
    file?: File
  ) => {
    if (!file) return;
    const pts = parseSpectrumTextFile(await file.text());
    if (pts.length < 10) {
      setStepFeedback((prev) => ({
        ...prev,
        [stepId]: "無法解析檔案：請上傳兩欄數值之 .csv / .txt / .dpt 檔案。",
      }));
      return;
    }
    const mode = instrument.includes("反射") ? "reflectance" : "transmittance";
    const res = matchCurveAgainstCodex(pts, mode, sop.gemCategory);
    if (res.matches.length === 0) {
      setStepFeedback((prev) => ({
        ...prev,
        [stepId]: "本波段未找到相符標準譜，建議改至「光譜＆包裹體判讀」頁面檢視全區疊圖。",
      }));
      return;
    }
    const top = res.matches[0];
    const autoSignals = inferEvidenceIdsFromFtirCode(top.entry.code);
    const isDanger = top.entry.nature === "treated" || top.entry.nature === "synthetic" || top.entry.nature === "simulant";

    updateCase((prev) => {
      const mergedSignals = Array.from(new Set([...prev.instrumentSignals, ...autoSignals]));
      const autoNote = `FTIR 自動比對：${top.entry.code} ${top.entry.title}（吻合 ${top.similarityPct}%｜${top.entry.treatmentLabel}）`;
      return {
        ...prev,
        instrumentSignals: mergedSignals,
        stepFtirMatch: {
          ...prev.stepFtirMatch,
          [stepId]: {
            code: top.entry.code,
            title: top.entry.title,
            similarityPct: top.similarityPct,
          },
        },
        stepDecisions: {
          ...prev.stepDecisions,
          [stepId]: isDanger ? "redflag" : top.entry.code === "DIA-T08" || top.entry.code === "DIA-T05" ? "need_retest" : "pass",
        },
        stepNotes: {
          ...prev.stepNotes,
          [stepId]: autoNote,
        },
      };
    });
    setStepFeedback((prev) => ({
      ...prev,
      [stepId]: `免 Key 自動抓峰完成！最吻合 ${top.entry.code}（${top.similarityPct}%），已自動寫入前段證據供後續顯微包裹體融合判讀！`,
    }));
  };

  // 當最後一關顯微包裹體 DINOv2 實拍比對「採納原石對照」時，自動寫回顯微關卡
  const handleAdoptInclusion = (stepId: string, match: LotusVisualMatch) => {
    const { item } = match;
    const isDanger =
      item.statusTag === "synthetic" ||
      item.statusTag === "lead_glass" ||
      item.statusTag === "diffused" ||
      item.statusTag === "dyed_coated" ||
      item.statusTag === "heated" ||
      item.statusTag === "heated_flux";
    updateCase((prev) => ({
      ...prev,
      adoptedInclusionId: item.id,
      adoptedInclusionSummary: {
        id: item.id,
        sourceLab: item.sourceLab || "Lotus",
        gemZh: item.gemZh,
        originZh: item.originZh,
        statusTag: item.statusTag,
        statusZh: item.statusZh,
        visualSimPct: match.visualSimPct,
      },
      stepDecisions: {
        ...prev.stepDecisions,
        [stepId]: isDanger ? "redflag" : "pass",
      },
      stepNotes: {
        ...prev.stepNotes,
        [stepId]: `顯微 DINOv2 實圖比對採納：${item.sourceLab || "Lotus"} ${item.id}（${item.gemZh}｜${item.originZh}｜${item.statusZh}，實圖相似度 ${match.visualSimPct.toFixed(1)}%）`,
      },
    }));
  };

  const resetCase = () => {
    const fresh = createEmptyCase(sop.id);
    fresh.gemCategory = sop.gemCategory;
    caseRef.current = fresh;
    setCaseData(fresh);
    saveActiveCase(fresh, instanceIdRef.current);
    setStepFeedback({});
  };

  const copySummary = async () => {
    const sigLabels = caseData.instrumentSignals
      .map((id) => signalMap.get(id)?.label)
      .filter(Boolean);
    const lines = [
      `【大千珠寶鑑定一路檢核與防漏紀錄】`,
      `SOP：${sop.title}`,
      `合約／單號：${caseData.caseNo || "未填寫"} ｜ 鑑定師：${caseData.appraiser || "未填寫"}`,
      `品項補充：${caseData.gemFreeText || "無"}`,
      `累積實測證據：${sigLabels.length > 0 ? sigLabels.join("；") : "無"}`,
      `最終閘門狀態：${
        stats.allCleared
          ? "✅ 全項檢測皆無異狀（准予簽核通過）"
          : stats.redflag > 0
          ? "🚨 檢出紅旗異常（禁止放行／須揭露處理或拒收）"
          : "⏳ 尚有未完成或待補測項目（禁止放行）"
      }`,
      `--------------------------------`,
      ...sop.steps.map((st) => {
        const d = caseData.stepDecisions[st.id] || "pending";
        const tag =
          d === "pass"
            ? "[通過]"
            : d === "redflag"
            ? "[紅旗異常]"
            : d === "need_retest"
            ? "[待補測]"
            : "[未檢]";
        const photoTag = caseData.stepPhotos[st.id] ? " [已附實拍]" : "";
        const note = caseData.stepNotes[st.id] ? ` — ${caseData.stepNotes[st.id]}` : "";
        return `${st.order}. ${tag}${photoTag} (${st.instrument}) ${st.title}${note}`;
      }),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // 忽略剪貼簿權限失敗
    }
  };

  if (!hydrated) {
    return <div className="codex-card p-6 text-sm">載入一路檢核鑑定工作台中...</div>;
  }

  return (
    <div className="space-y-5">
      {/* 分店設備配置選擇器 */}
      <BranchSelectorBar
        branchId={branchId}
        onChange={handleBranchChange}
        layoutPrefix="checklist"
      />

      {/* 頁首：案件設定＋總放行閘門 */}
      <section className="codex-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="codex-badge codex-badge-success">100% 免 API Key · 一路檢查一路拍照</span>
              <span className="codex-badge">前段儀器證據自動帶入最後顯微包裹體判讀</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold">
              一路檢核・全程拍照輔助防漏 SOP（Anti-Oversight Gate）
            </h1>
            <p className="text-sm mt-1" style={{ color: "var(--muted)" }}>
              從第一台精密儀器一路檢查到最後顯微鏡，每一關都能當場拍照留底與快選實測特徵；系統會把一路通過與異常證據自動彙整給最後的包裹體自動判讀器，全關無紅旗才解鎖放行！
            </p>
          </div>
          <div className="flex flex-wrap gap-2 print:hidden">
            <button type="button" onClick={copySummary} className="codex-btn-outline text-xs">
              <Copy className="w-3.5 h-3.5" />
              <span>{copied ? "已複製紀錄！" : "複製文字紀錄"}</span>
            </button>
            <button type="button" onClick={() => window.print()} className="codex-btn-outline text-xs">
              <Printer className="w-3.5 h-3.5" />
              <span>列印／存 PDF 含照單</span>
            </button>
            <button type="button" onClick={resetCase} className="codex-btn-outline text-xs">
              <RotateCcw className="w-3.5 h-3.5" />
              <span>開立新案件</span>
            </button>
          </div>
        </div>

        {/* 案件基本資料與品項 SOP 選擇 */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5">
            <label className="block text-xs font-bold mb-1" style={{ color: "var(--muted)" }}>
              選擇鑑定品項與防漏 SOP
            </label>
            <select
              value={sop.id}
              onChange={(e) => {
                const nextSopId = e.target.value;
                updateCase((prev) => ({
                  ...prev,
                  activeSopId: nextSopId,
                  gemCategory: sopIdToGemCategory(nextSopId),
                }));
              }}
              className="codex-select text-sm font-semibold"
            >
              {ANTI_OVERSIGHT_SOPS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-bold mb-1" style={{ color: "var(--muted)" }}>
              宣稱品名／產地備註（協助縮小範圍）
            </label>
            <input
              type="text"
              value={caseData.gemFreeText}
              onChange={(e) => updateCase((prev) => ({ ...prev, gemFreeText: e.target.value }))}
              placeholder="如：鴿血紅無燒、緬甸、A貨"
              className="codex-input text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-bold mb-1" style={{ color: "var(--muted)" }}>
              合約／單號
            </label>
            <input
              type="text"
              value={caseData.caseNo}
              onChange={(e) => updateCase((prev) => ({ ...prev, caseNo: e.target.value }))}
              placeholder="01A2612005"
              className="codex-input text-sm font-mono"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-bold mb-1" style={{ color: "var(--muted)" }}>
              鑑定師姓名
            </label>
            <input
              type="text"
              value={caseData.appraiser}
              onChange={(e) => updateCase((prev) => ({ ...prev, appraiser: e.target.value }))}
              placeholder="姓名"
              className="codex-input text-sm"
            />
          </div>
        </div>

        {/* 核心防漏警示橫幅 */}
        <div
          className="p-3.5 border flex items-start gap-2.5"
          style={{ background: "var(--warn-bg)", borderColor: "var(--warn-border)" }}
        >
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" style={{ color: "var(--warn)" }} />
          <div className="text-sm space-y-0.5">
            <div className="font-bold" style={{ color: "var(--warn)" }}>
              適用情境：{sop.scenario}
            </div>
            <p className="leading-relaxed" style={{ color: "var(--text)" }}>
              {sop.criticalWarning}
            </p>
          </div>
        </div>

        {/* 吉林／台中店替代儀器引導 */}
        {branchId !== "yanji" && plan.canUseGuidance.length > 0 && (
          <div
            className="p-3.5 border space-y-1.5 text-xs sm:text-sm"
            style={{ background: "var(--info-bg)", borderColor: "var(--info-border)" }}
          >
            <div className="font-bold" style={{ color: "var(--info)" }}>
              {branch.shortName}設備替代方案（已隱藏無配置儀器：{plan.hiddenInstruments.join("、")}）
            </div>
            <ul className="list-disc pl-5 space-y-1 leading-relaxed">
              {plan.canUseGuidance.map((g, i) => (
                <li key={i}>{g}</li>
              ))}
            </ul>
            {plan.transferToYanjiTriggers.map((tr, i) => (
              <div key={i} className="font-semibold pt-1" style={{ color: "var(--warn)" }}>
                ⚠ {tr}
              </div>
            ))}
          </div>
        )}

        {/* 放行閘門狀態列（硬鎖機制 + 累積證據總覽） */}
        <div
          className="p-4 border space-y-2.5"
          style={{
            background: stats.allCleared
              ? "var(--success-bg)"
              : stats.redflag > 0
              ? "var(--danger-bg)"
              : "var(--surface-2)",
            borderColor: stats.allCleared
              ? "var(--success-border)"
              : stats.redflag > 0
              ? "var(--danger-border)"
              : "var(--border-strong)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {stats.allCleared ? (
                <ShieldCheck className="w-6 h-6 shrink-0" style={{ color: "var(--success)" }} />
              ) : (
                <ShieldAlert
                  className="w-6 h-6 shrink-0"
                  style={{ color: stats.redflag > 0 ? "var(--danger)" : "var(--text)" }}
                />
              )}
              <div>
                <div
                  className="font-bold text-base"
                  style={{
                    color: stats.allCleared
                      ? "var(--success)"
                      : stats.redflag > 0
                      ? "var(--danger)"
                      : "var(--text)",
                  }}
                >
                  {stats.allCleared
                    ? "全項檢測皆無異狀 — 准予簽核通過（天然未見隱匿處理）"
                    : stats.redflag > 0
                    ? `禁止放行！已觸發 ${stats.redflag} 項紅旗異常（發現處理／合成／仿品或高危特徵）`
                    : `尚未放行：尚有 ${stats.pending} 項未檢、${stats.retest} 項待補測`}
                </div>
                <div className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                  通過 {stats.pass}/{stats.total} ｜ 紅旗 {stats.redflag} ｜ 待補測 {stats.retest} ｜ 已留存實拍照片 {stats.photoCount} 張 ｜ 累積儀器證據 {caseData.instrumentSignals.length} 項
                </div>
              </div>
            </div>

            <div className="w-full sm:w-48 h-[4px]" style={{ background: "var(--border)" }}>
              <div
                className="h-full transition-all"
                style={{
                  width: `${Math.round((stats.pass / stats.total) * 100)}%`,
                  background: stats.redflag > 0 ? "var(--danger)" : "var(--text)",
                }}
              />
            </div>
          </div>

          {caseData.instrumentSignals.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t text-xs" style={{ borderColor: "var(--border)" }}>
              <span className="font-bold" style={{ color: "var(--muted)" }}>
                本案已累積前段儀器證據：
              </span>
              {caseData.instrumentSignals.map((sigId) => {
                const meta = signalMap.get(sigId);
                if (!meta) return null;
                return (
                  <button
                    key={sigId}
                    type="button"
                    onClick={() => {
                      const ownerStep = sop.steps.find((st) =>
                        (SOP_STEP_QUICK_SIGNALS[st.id] || []).includes(sigId)
                      );
                      if (ownerStep) {
                        toggleStepSignal(ownerStep.id, sigId);
                      } else {
                        updateCase((prev) => ({
                          ...prev,
                          instrumentSignals: prev.instrumentSignals.filter((x) => x !== sigId),
                        }));
                      }
                    }}
                    title="點擊立即取消此項前段證據"
                    className={`codex-badge !text-[11px] inline-flex items-center gap-1 cursor-pointer hover:opacity-80 ${
                      meta.severity === "redflag"
                        ? "codex-badge-danger"
                        : meta.severity === "warn"
                        ? "codex-badge-warn"
                        : "codex-badge-success"
                    }`}
                  >
                    <span>{meta.label}</span>
                    <X className="w-3 h-3" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* ==================== 逐關檢測清單（最外層僅顯示儀器名稱，點入展開可點選圖譜結果卡片） ==================== */}
      <div className="flex items-center justify-between gap-2 px-0.5 print:hidden">
        <span className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
          點選下列儀器展開可能結果與標準圖譜（可直接點擊圖譜勾選／取消）
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const allOpen: Record<string, boolean> = {};
              for (const st of sop.steps) allOpen[st.id] = true;
              setExpandedSteps(allOpen);
            }}
            className="codex-btn-outline !py-0.5 !px-2 text-[11px]"
          >
            全部展開
          </button>
          <button
            type="button"
            onClick={() => setExpandedSteps({})}
            className="codex-btn-outline !py-0.5 !px-2 text-[11px]"
          >
            全部收合
          </button>
        </div>
      </div>

      <div className="space-y-2.5">
        {sop.steps.map((step) => {
          const state = caseData.stepDecisions[step.id] || "pending";
          const stepPhoto = caseData.stepPhotos[step.id];
          const ftirSummary = caseData.stepFtirMatch[step.id];
          const quickSignalIds = SOP_STEP_QUICK_SIGNALS[step.id] || [];
          const quickMetas = quickSignalIds
            .map((id) => signalMap.get(id))
            .filter((m): m is NonNullable<typeof m> => Boolean(m));
          const selectedCount = quickSignalIds.filter((id) =>
            caseData.instrumentSignals.includes(id)
          ).length;
          const isFtirStep = step.instrument.includes("FTIR");
          const isMicroStep = step.instrument === "顯微鏡/光學";
          const stepOpen = !!expandedSteps[step.id];
          const guideOpen = !!expandedGuides[step.id];

          const statusBadgeText =
            state === "pass"
              ? "通過"
              : state === "redflag"
              ? "紅旗異常"
              : state === "need_retest"
              ? "待補測"
              : "未檢";
          const statusBadgeClass =
            state === "pass"
              ? "codex-badge-success"
              : state === "redflag"
              ? "codex-badge-danger"
              : state === "need_retest"
              ? "codex-badge-warn"
              : "";

          return (
            <article
              key={step.id}
              ref={(el) => {
                stepArticleRefs.current[step.id] = el;
              }}
              className="codex-card overflow-hidden"
              style={{
                borderLeft:
                  state === "pass"
                    ? "4px solid var(--success)"
                    : state === "redflag"
                    ? "4px solid var(--danger)"
                    : state === "need_retest"
                    ? "4px solid var(--warn)"
                    : "4px solid var(--border-strong)",
              }}
            >
              {/* 最外層極簡列：只顯示 STEP ＋ 儀器名稱 ＋ 狀態摘要，點整列即可展開／收合 */}
              <button
                type="button"
                onClick={() => toggleStep(step.id)}
                aria-expanded={stepOpen}
                className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                style={{
                  background: stepOpen ? "var(--surface-2)" : "var(--surface)",
                }}
              >
                <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                  <span
                    className="font-mono font-bold text-xs px-2 py-0.5 border shrink-0"
                    style={{ borderColor: "var(--text)" }}
                  >
                    STEP {step.order}
                  </span>
                  <span className="text-base sm:text-lg font-bold tracking-tight">
                    {step.instrument}
                  </span>
                  {selectedCount > 0 && (
                    <span className="codex-badge !text-[11px]">
                      已選 {selectedCount} 項結果
                    </span>
                  )}
                  {(stepPhoto || (isMicroStep && caseData.inclusionPhotos.length > 0)) && (
                    <span className="codex-badge codex-badge-info !text-[11px]">
                      {isMicroStep ? `已拍 ${caseData.inclusionPhotos.length} 張顯微照` : "已附實拍"}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className={`codex-badge ${statusBadgeClass}`}>{statusBadgeText}</span>
                  <span className="text-xs font-semibold hidden sm:inline" style={{ color: "var(--muted)" }}>
                    {stepOpen ? "收合" : "點選檢核"}
                  </span>
                  {stepOpen ? (
                    <ChevronUp className="w-4 h-4" style={{ color: "var(--muted)" }} />
                  ) : (
                    <ChevronDown className="w-4 h-4" style={{ color: "var(--muted)" }} />
                  )}
                </div>
              </button>

              {/* 點入後才展開的完整檢核內容（可能結果圖譜卡片 ＋ 拍照 ＋ 標準說明 ＋ 備註） */}
              {stepOpen && (
                <div
                  className="p-4 sm:p-5 border-t space-y-4"
                  style={{ borderColor: "var(--border)" }}
                >
                  {/* 內層標頭：檢驗任務名稱 ＋ 查看三欄標準按鈕 ＋ 手動三態按鈕 */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs" style={{ color: "var(--muted)" }}>
                          權威依據：{step.authoritySource}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleGuide(step.id)}
                          className="codex-btn-outline !py-0.5 !px-2 text-[11px] print:hidden"
                          aria-expanded={guideOpen}
                        >
                          <BookOpen className="w-3 h-3" />
                          <span>{guideOpen ? "收合檢測標準" : "檢視檢測／通過／紅旗標準"}</span>
                          {guideOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        </button>
                      </div>
                      <h2 className="text-sm sm:text-base font-bold">{step.title}</h2>
                    </div>

                    <div className="flex flex-wrap gap-1.5 print:hidden">
                      <button
                        type="button"
                        onClick={() => setStepState(step.id, "pass")}
                        className="px-3 py-1.5 text-xs font-bold border inline-flex items-center gap-1 cursor-pointer"
                        style={{
                          background: state === "pass" ? "var(--success)" : "var(--surface)",
                          color: state === "pass" ? "#ffffff" : "var(--success)",
                          borderColor: "var(--success-border)",
                        }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>檢測通過</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStepState(step.id, "need_retest")}
                        className="px-3 py-1.5 text-xs font-bold border inline-flex items-center gap-1 cursor-pointer"
                        style={{
                          background: state === "need_retest" ? "var(--warn)" : "var(--surface)",
                          color: state === "need_retest" ? "#ffffff" : "var(--warn)",
                          borderColor: "var(--warn-border)",
                        }}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>待補測</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStepState(step.id, "redflag")}
                        className="px-3 py-1.5 text-xs font-bold border inline-flex items-center gap-1 cursor-pointer"
                        style={{
                          background: state === "redflag" ? "var(--danger)" : "var(--surface)",
                          color: state === "redflag" ? "#ffffff" : "var(--danger)",
                          borderColor: "var(--danger-border)",
                        }}
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>紅旗異常</span>
                      </button>
                    </div>
                  </div>

                  {/* 權威判讀準則三欄（預設收合，點選才展開） */}
                  {guideOpen && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                      <div className="codex-panel p-3">
                        <div className="text-xs font-bold mb-1" style={{ color: "var(--muted)" }}>如何檢測</div>
                        <p className="leading-relaxed" style={{ color: "var(--text-soft)" }}>
                          {renderFormattedText(step.howToCheck)}
                        </p>
                      </div>
                      <div className="p-3 border" style={{ background: "var(--success-bg)", borderColor: "var(--success-border)" }}>
                        <div className="text-xs font-bold mb-1" style={{ color: "var(--success)" }}>通過標準（天然無異狀）</div>
                        <p className="leading-relaxed" style={{ color: "var(--text)" }}>
                          {renderFormattedText(step.passCriteria)}
                        </p>
                      </div>
                      <div className="p-3 border" style={{ background: "var(--danger-bg)", borderColor: "var(--danger-border)" }}>
                        <div className="text-xs font-bold mb-1" style={{ color: "var(--danger)" }}>紅旗警訊（禁止放行！）</div>
                        <p className="leading-relaxed" style={{ color: "var(--text)" }}>
                          {renderFormattedText(step.redFlagCriteria)}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* 主角區塊：可能結果 ＋ 下方對應實機標準圖譜（整張卡片與圖譜皆可直接點選勾選／取消！） */}
                  {quickMetas.length > 0 && (
                    <div className="codex-panel p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold" style={{ color: "var(--text)" }}>
                          對照儀器畫面，直接點選最相符的可能結果與圖譜（再點一次可取消並清除備註）：
                        </div>
                        <span className="text-[11px]" style={{ color: "var(--muted)" }}>
                          已自動連動後續顯微包裹體判讀
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {quickMetas.map((meta) => (
                          <SignalSpectrumCard
                            key={meta.id}
                            signal={meta}
                            gemCategory={sop.gemCategory}
                            active={caseData.instrumentSignals.includes(meta.id)}
                            onToggle={() => toggleStepSignal(step.id, meta.id)}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 本關拍照留底 ＋ FTIR 快速免 Key 自動對比列 */}
                  {!isMicroStep && (
                    <div className="border p-3 space-y-2.5" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
                      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                        <span className="text-xs font-bold">
                          本關拍照輔助與實測留底（{step.instrument}）
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <input
                            ref={(el) => {
                              camInputRefs.current[step.id] = el;
                            }}
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={(e) => {
                              handleStepPhoto(step.id, e.target.files?.[0]);
                              e.target.value = "";
                            }}
                            className="hidden"
                          />
                          <input
                            ref={(el) => {
                              fileInputRefs.current[step.id] = el;
                            }}
                            type="file"
                            accept="image/*"
                            onChange={(e) => {
                              handleStepPhoto(step.id, e.target.files?.[0]);
                              e.target.value = "";
                            }}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => camInputRefs.current[step.id]?.click()}
                            className="codex-btn-primary !py-1 !px-2.5 text-xs"
                          >
                            <Camera className="w-3.5 h-3.5" /> 拍儀器螢幕
                          </button>
                          <button
                            type="button"
                            onClick={() => fileInputRefs.current[step.id]?.click()}
                            className="codex-btn-outline !py-1 !px-2.5 text-xs"
                          >
                            <Upload className="w-3.5 h-3.5" /> 上傳截圖
                          </button>

                          {isFtirStep && (
                            <>
                              <label className="codex-btn-outline !py-1 !px-2.5 text-xs cursor-pointer">
                                <FileSpreadsheet className="w-3.5 h-3.5" /> 匯入 .csv/.dpt 自動比對
                                <input
                                  type="file"
                                  accept=".csv,.txt,.dpt,.asc"
                                  onChange={(e) => {
                                    handleStepCsvMatch(step.id, step.instrument, e.target.files?.[0]);
                                    e.target.value = "";
                                  }}
                                  className="hidden"
                                />
                              </label>
                              <Link
                                href={`/analyze?tab=photo&gem=${sop.gemCategory}&stepId=${step.id}`}
                                className="codex-btn-outline !py-1 !px-2.5 text-xs"
                              >
                                <Activity className="w-3.5 h-3.5" /> 翻拍兩點抽曲線比對 →
                              </Link>
                            </>
                          )}
                        </div>
                      </div>

                      {ftirSummary && (
                        <div className="codex-panel px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
                          <span>
                            <strong>本關 FTIR 自動比對結果：</strong>
                            <span className="font-mono font-bold">{ftirSummary.code}</span> {ftirSummary.title}（吻合 {ftirSummary.similarityPct}%）
                          </span>
                          <Link href={`/ftir?code=${ftirSummary.code}`} className="underline font-semibold">
                            查標準圖譜 →
                          </Link>
                        </div>
                      )}

                      {stepFeedback[step.id] && (
                        <div className="text-xs font-semibold" style={{ color: "var(--info)" }}>
                          {stepFeedback[step.id]}
                        </div>
                      )}

                      {stepPhoto && (
                        <div className="flex items-start gap-3 pt-1">
                          <button
                            type="button"
                            onClick={() => setLightboxPhoto({ title: `STEP ${step.order} · ${step.instrument}`, src: stepPhoto })}
                            className="border overflow-hidden w-36 h-24 shrink-0 bg-black flex items-center justify-center relative group cursor-pointer"
                            style={{ borderColor: "var(--border-strong)" }}
                            title="點擊放大檢視"
                          >
                            <img src={stepPhoto} alt={`${step.instrument} 實拍`} className="w-full h-full object-contain" />
                            <span className="absolute bottom-1 right-1 bg-black/70 text-white text-[10px] px-1.5 py-0.5 inline-flex items-center gap-0.5 print:hidden">
                              <Eye className="w-3 h-3" /> 放大
                            </span>
                          </button>
                          <div className="text-xs space-y-1.5 flex-1">
                            <div className="font-bold">已留存 {step.instrument} 實拍畫面</div>
                            <p style={{ color: "var(--muted)" }}>
                              點擊縮圖可放大比對；列印鑑定單時會連同本照片一起保存。
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                updateCase((prev) => {
                                  const nextPhotos = { ...prev.stepPhotos };
                                  delete nextPhotos[step.id];
                                  return { ...prev, stepPhotos: nextPhotos };
                                })
                              }
                              className="text-xs underline inline-flex items-center gap-1 print:hidden"
                              style={{ color: "var(--danger)" }}
                            >
                              <Trash2 className="w-3 h-3" /> 移除照片
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 最後一關（顯微鏡／光學）：展開免 Key 包裹體自動判讀器 */}
                  {isMicroStep && (
                    <div className="border-t pt-3.5 space-y-3" style={{ borderColor: "var(--border)" }}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Microscope className="w-4 h-4" />
                          <span className="font-bold text-sm">
                            顯微包裹體拍照自動判讀器（已自動帶入前面 {stats.pass} 關通過、{stats.redflag} 關紅旗與 {caseData.instrumentSignals.length} 項儀器證據）
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowMicroMatcher((v) => !v)}
                          className="codex-btn-outline !py-1 !px-2.5 text-xs print:hidden"
                        >
                          {showMicroMatcher ? "收合顯微自動判讀器" : "展開顯微自動判讀器"}
                        </button>
                      </div>

                      {showMicroMatcher && (
                        <InclusionAutoMatcher
                          gemCategory={caseData.gemCategory}
                          onGemCategoryChange={(cat: GemCategoryId | "all") =>
                            updateCase((prev) => ({ ...prev, gemCategory: cat }))
                          }
                          gemFreeText={caseData.gemFreeText}
                          onGemFreeTextChange={(val) =>
                            updateCase((prev) => ({ ...prev, gemFreeText: val }))
                          }
                          instrumentSignals={caseData.instrumentSignals}
                          onToggleInstrumentSignal={(sigId) => {
                            // 若該證據屬於本 SOP 某個步驟，同步連動更新該步驟備註與狀態！
                            const ownerStep = sop.steps.find((st) =>
                              (SOP_STEP_QUICK_SIGNALS[st.id] || []).includes(sigId)
                            );
                            if (ownerStep) {
                              toggleStepSignal(ownerStep.id, sigId);
                              return;
                            }
                            updateCase((prev) => ({
                              ...prev,
                              instrumentSignals: prev.instrumentSignals.includes(sigId)
                                ? prev.instrumentSignals.filter((x) => x !== sigId)
                                : [...prev.instrumentSignals, sigId],
                            }));
                          }}
                          onClearInstrumentSignals={() =>
                            updateCase((prev) => {
                              const nextNotes = { ...prev.stepNotes };
                              const nextDecisions = { ...prev.stepDecisions };
                              for (const st of sop.steps) {
                                const qIds = SOP_STEP_QUICK_SIGNALS[st.id] || [];
                                if (qIds.some((id) => prev.instrumentSignals.includes(id))) {
                                  const labels = qIds
                                    .map((id) => signalMap.get(id)?.label)
                                    .filter((l): l is string => Boolean(l));
                                  const segs = (nextNotes[st.id] || "")
                                    .split("；")
                                    .map((s) => s.trim())
                                    .filter((s) => s && !labels.includes(s));
                                  nextNotes[st.id] = segs.join("；");
                                  nextDecisions[st.id] = "pending";
                                }
                              }
                              return {
                                ...prev,
                                instrumentSignals: [],
                                stepNotes: nextNotes,
                                stepDecisions: nextDecisions,
                              };
                            })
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
                          onAdoptLotusMatch={(m) => handleAdoptInclusion(step.id, m)}
                          embeddedInSop
                          activeSopId={sop.id}
                          stepDecisions={caseData.stepDecisions}
                          branchId={branchId}
                          sopProgressLabel={`已自動同步本案前段進度（${branch.shortName}）：通過 ${stats.pass}/${stats.total} 關、紅旗 ${stats.redflag} 項、累積 ${caseData.instrumentSignals.length} 項精密儀器證據`}
                        />
                      )}
                    </div>
                  )}

                  {/* 本關備註＋相關標準 FTIR 捷徑 */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-1">
                    <input
                      type="text"
                      value={caseData.stepNotes[step.id] || ""}
                      onChange={(e) =>
                        updateCase((prev) => ({
                          ...prev,
                          stepNotes: { ...prev.stepNotes, [step.id]: e.target.value },
                        }))
                      }
                      placeholder="填寫本關實測數據或異常備註（勾選上方圖譜結果會自動帶入，取消也會自動移除）..."
                      className="codex-input flex-1 text-sm !py-1.5"
                    />
                    {step.relatedFtirCodes && step.relatedFtirCodes.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 shrink-0 print:hidden">
                        {step.relatedFtirCodes.slice(0, 4).map((code) => (
                          <Link
                            key={code}
                            href={`/ftir?code=${encodeURIComponent(code)}`}
                            className="codex-badge font-mono text-[11px] hover:underline"
                          >
                            <Activity className="w-3 h-3" /> {code}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* 點擊放大檢視儀器實拍燈箱 */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="codex-card max-w-4xl w-full p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-sm">{lightboxPhoto.title} — 實拍檢視</div>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                className="codex-btn-outline !py-1 !px-2 text-xs"
              >
                <X className="w-4 h-4" /> 關閉
              </button>
            </div>
            <div className="bg-black max-h-[75vh] overflow-auto flex items-center justify-center">
              <img src={lightboxPhoto.src} alt={lightboxPhoto.title} className="max-w-full max-h-[75vh] object-contain" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ChecklistPage() {
  return (
    <Suspense fallback={<div className="codex-card p-6 text-sm">載入一路檢核工作台中...</div>}>
      <ChecklistInner />
    </Suspense>
  );
}
