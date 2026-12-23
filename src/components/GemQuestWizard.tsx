"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import {
  Camera,
  Upload,
  CheckCircle2,
  XCircle,
  Clock,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Sparkles,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Activity,
  Microscope,
  Copy,
  Printer,
  Trash2,
  Eye,
  X,
  ListChecks,
  Compass,
  Play,
} from "lucide-react";
import { ANTI_OVERSIGHT_SOPS } from "@/data/sops";
import {
  inferEvidenceIdsFromFtirCode,
  INSTRUMENT_EVIDENCE_ITEMS,
  SOP_STEP_QUICK_SIGNALS,
} from "@/lib/inclusion-analyzer";
import type { SpectrumMatchResult } from "@/lib/spectrum-matcher";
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
import {
  buildInstrumentWatchouts,
  computeQuestVerdict,
  type UnknownGemCandidate,
} from "@/lib/quest-verdict-engine";
import { SignalSpectrumCard } from "@/components/SignalSpectrumCard";
import { InlineFtirCapture } from "@/components/InlineFtirCapture";
import { InclusionAutoMatcher } from "@/components/InclusionAutoMatcher";
import { BranchSelectorBar } from "@/components/BranchSelectorBar";
import { BRANCH_PROFILES, buildBranchAwareSop } from "@/lib/branch-profiles";
import { loadCodexSettings, saveCodexSettings } from "@/lib/settings";
import {
  PILL_SPRING,
  QUEST_SPRING,
  accordionVariants,
  stageSlideVariants,
} from "@/lib/motion-presets";
import type { BranchId, GemCategoryId } from "@/types/codex";

type QuestStage = "start" | "unknown_ftir" | "step" | "verdict";

/** 開局九宮格友善名稱與視覺色點（對應 9 套權威防漏 SOP） */
const GEM_QUEST_CARDS: Array<{
  sopId: string;
  shortName: string;
  subLabel: string;
  dotColor: string;
}> = [
  { sopId: "sop-diamond-colorless", shortName: "無色鑽石", subLabel: "防 HPHT 改色 / CVD", dotColor: "#94a3b8" },
  { sopId: "sop-diamond-fancy", shortName: "彩色鑽石", subLabel: "防輻照退火 / 改色", dotColor: "#eab308" },
  { sopId: "sop-ruby", shortName: "紅寶石", subLabel: "無燒 / 低溫燒 / 鉛玻璃", dotColor: "#dc2626" },
  { sopId: "sop-sapphire", shortName: "藍寶石・帕帕拉夏", subLabel: "無燒 / HPHT / Be 擴散", dotColor: "#2563eb" },
  { sopId: "sop-emerald", shortName: "祖母綠", subLabel: "無油 / 雪松油 / 環氧膠", dotColor: "#16a34a" },
  { sopId: "sop-jadeite", shortName: "翡翠", subLabel: "A 貨 / B 貨 / C 貨 / 仿品", dotColor: "#059669" },
  { sopId: "sop-spinel", shortName: "尖晶石", subLabel: "405 FWHM 查熱處理", dotColor: "#e11d48" },
  { sopId: "sop-paraiba", shortName: "帕拉伊巴碧璽", subLabel: "驗 Cu 銅 / 攔截磷灰石", dotColor: "#06b6d4" },
  { sopId: "sop-alexandrite", shortName: "亞歷山大石", subLabel: "防合成 / 變色剛玉", dotColor: "#7c3aed" },
  { sopId: "sop-pearl", shortName: "珍珠＆有機寶石", subLabel: "海水淡水 / 染色 / 象牙", dotColor: "#d97706" },
];

export function GemQuestWizard() {
  const searchParams = useSearchParams();
  const sopFromUrl = searchParams.get("sop");
  const modeFromUrl = searchParams.get("mode");

  const [caseData, setCaseData] = useState<ActiveInspectionCase>(() =>
    createEmptyCase(sopFromUrl || ANTI_OVERSIGHT_SOPS[0].id)
  );
  const caseRef = useRef<ActiveInspectionCase>(caseData);
  const instanceIdRef = useRef<string>(`quest_${Math.random().toString(36).slice(2)}`);
  const [hydrated, setHydrated] = useState(false);

  const [stage, setStage] = useState<QuestStage>("start");
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [navDirection, setNavDirection] = useState<number>(1);
  const [branchId, setBranchId] = useState<BranchId>("yanji");
  const [showBranchGuide, setShowBranchGuide] = useState<boolean>(false);
  const [showGuide, setShowGuide] = useState<boolean>(false);
  const [showFtirDrawer, setShowFtirDrawer] = useState<boolean>(false);
  const [showLiveInsights, setShowLiveInsights] = useState<boolean>(false);
  const [showCaseMeta, setShowCaseMeta] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);
  const [lightboxSrc, setLightboxSrc] = useState<{ title: string; src: string } | null>(null);

  const camInputRef = useRef<HTMLInputElement>(null);
  const albumInputRef = useRef<HTMLInputElement>(null);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const stepPillRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const clearAutoAdvance = () => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (autoAdvanceTimerRef.current !== null) {
        window.clearTimeout(autoAdvanceTimerRef.current);
      }
    };
  }, []);

  const baseSop =
    ANTI_OVERSIGHT_SOPS.find((s) => s.id === caseData.activeSopId) || ANTI_OVERSIGHT_SOPS[0];

  const { sop, branch, plan } = useMemo(
    () => buildBranchAwareSop(baseSop, branchId),
    [baseSop, branchId]
  );

  // 分店切換導致關卡數縮減時，安全夾住 stepIdx 不越界
  useEffect(() => {
    if (stepIdx >= sop.steps.length) {
      setStepIdx(Math.max(0, sop.steps.length - 1));
    }
  }, [sop.steps.length, stepIdx]);

  const handleBranchChange = (nextBranch: BranchId) => {
    clearAutoAdvance();
    setBranchId(nextBranch);
    const cur = loadCodexSettings();
    saveCodexSettings({ ...cur, branchId: nextBranch });
    const prof = BRANCH_PROFILES[nextBranch];
    if (nextBranch === "yanji") {
      flashToast(`已切換「${prof.shortName}」：顯示完整 8 機流程（含 GLIS、PL、UV-Vis、雙拉曼）`);
    } else {
      flashToast(
        `已切換「${prof.shortName}」：隱藏無配置儀器，啟用 ID100／CCF／UV 燈替代流程`
      );
    }
  };

  const signalMap = useMemo(
    () => new Map(INSTRUMENT_EVIDENCE_ITEMS.map((item) => [item.id, item])),
    []
  );

  // 初始化載入本機進行中案件與分店設定，並與 /checklist、/analyze 即時同步
  useEffect(() => {
    setBranchId(loadCodexSettings().branchId || "yanji");
    const onSettingsUpdated = () => {
      setBranchId(loadCodexSettings().branchId || "yanji");
    };
    window.addEventListener("codex:settings-updated", onSettingsUpdated);

    const loaded = loadActiveCase();
    if (modeFromUrl === "ftir") {
      caseRef.current = loaded;
      setCaseData(loaded);
      setStage("unknown_ftir");
    } else if (sopFromUrl && ANTI_OVERSIGHT_SOPS.some((s) => s.id === sopFromUrl)) {
      const next: ActiveInspectionCase =
        loaded.activeSopId === sopFromUrl
          ? loaded
          : {
              ...createEmptyCase(sopFromUrl),
              caseNo: loaded.caseNo,
              appraiser: loaded.appraiser,
              gemCategory: sopIdToGemCategory(sopFromUrl),
            };
      caseRef.current = next;
      setCaseData(next);
      saveActiveCase(next, instanceIdRef.current);
      setStepIdx(0);
      setStage("step");
    } else {
      caseRef.current = loaded;
      setCaseData(loaded);
      setStage("start");
    }
    setHydrated(true);

    const onUpdated = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{ caseData?: ActiveInspectionCase; sourceId?: string } | ActiveInspectionCase>
      ).detail;
      if (!detail) return;
      if ("sourceId" in detail && detail.sourceId === instanceIdRef.current) return;
      const incoming =
        "caseData" in detail && detail.caseData ? detail.caseData : (detail as ActiveInspectionCase);
      caseRef.current = incoming;
      setCaseData(incoming);
    };
    window.addEventListener("codex:case-updated", onUpdated);
    return () => {
      window.removeEventListener("codex:case-updated", onUpdated);
      window.removeEventListener("codex:settings-updated", onSettingsUpdated);
    };
  }, [sopFromUrl, modeFromUrl]);

  const updateCase = (updater: (prev: ActiveInspectionCase) => ActiveInspectionCase) => {
    const next = updater(caseRef.current);
    caseRef.current = next;
    setCaseData(next);
    saveActiveCase(next, instanceIdRef.current);
  };

  const flashToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? "" : cur)), 3800);
  };

  const verdict = useMemo(
    () => computeQuestVerdict(sop, caseData, branchId),
    [sop, caseData, branchId]
  );
  const liveWatchouts = useMemo(
    () => buildInstrumentWatchouts(sop, new Set(caseData.instrumentSignals), branchId),
    [sop, caseData.instrumentSignals, branchId]
  );

  // 切換關卡時自動將當前關卡膠囊滑動至螢幕中央
  useEffect(() => {
    if (stage !== "step") return;
    const pill = stepPillRefs.current[stepIdx];
    if (pill) {
      pill.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [stage, stepIdx, sop.id]);

  // 切換關卡時預設收合輔助說明並平滑捲回頂端（附方向感知滑動）
  const goToStart = () => {
    clearAutoAdvance();
    setNavDirection(-1);
    setStage("start");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goToUnknownFtir = () => {
    clearAutoAdvance();
    setNavDirection(1);
    setStage("unknown_ftir");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goToStep = (idx: number, explicitDir?: number) => {
    clearAutoAdvance();
    const safeIdx = Math.max(0, Math.min(sop.steps.length - 1, idx));
    const dir =
      explicitDir ??
      (stage === "verdict"
        ? -1
        : stage === "step"
        ? safeIdx >= stepIdx
          ? 1
          : -1
        : 1);
    setNavDirection(dir);
    setStepIdx(safeIdx);
    setStage("step");
    setShowGuide(false);
    setShowFtirDrawer(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goToVerdict = () => {
    clearAutoAdvance();
    setNavDirection(1);
    setStage("verdict");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /** 選中圖譜、標記通過／待補測／紅旗異常或採納顯微對照後，短暫呈現視覺回饋再自動絲滑進下一關 */
  const scheduleAutoAdvance = (fromIdx: number, delayMs = 340) => {
    clearAutoAdvance();
    const total = sop.steps.length;
    autoAdvanceTimerRef.current = window.setTimeout(() => {
      autoAdvanceTimerRef.current = null;
      if (fromIdx < total - 1) {
        goToStep(fromIdx + 1, 1);
      } else {
        goToVerdict();
      }
    }, delayMs);
  };

  // 路徑 A：選完自己認定的寶石 → 直接從第 1 關開局
  const startQuestWithSop = (sopId: string) => {
    clearAutoAdvance();
    const fresh = createEmptyCase(sopId);
    fresh.gemCategory = sopIdToGemCategory(sopId);
    fresh.caseNo = caseRef.current.caseNo;
    fresh.appraiser = caseRef.current.appraiser;
    caseRef.current = fresh;
    setCaseData(fresh);
    saveActiveCase(fresh, instanceIdRef.current);
    setNavDirection(1);
    setStepIdx(0);
    setShowGuide(false);
    setShowFtirDrawer(false);
    setStage("step");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // 繼續上次未完成的破關
  const resumeActiveQuest = () => {
    const firstPending = sop.steps.findIndex(
      (st) => (caseData.stepDecisions[st.id] || "pending") === "pending"
    );
    if (firstPending >= 0) {
      goToStep(firstPending, 1);
    } else {
      goToVerdict();
    }
  };

  const resetAll = () => {
    clearAutoAdvance();
    const fresh = createEmptyCase(sop.id);
    fresh.gemCategory = sop.gemCategory;
    caseRef.current = fresh;
    setCaseData(fresh);
    saveActiveCase(fresh, instanceIdRef.current);
    setNavDirection(-1);
    setStepIdx(0);
    setStage("start");
    window.scrollTo({ top: 0, behavior: "smooth" });
    flashToast("已開立全新空白鑑定案件");
  };

  // 路徑 B：未知寶石拍完 FTIR → 選定最可能品項，自動將 FTIR 結果帶入對應 SOP 第 1 個 FTIR 關卡並直達下一關！
  const handleSelectUnknownCandidate = (
    cand: UnknownGemCandidate,
    photoDataUrl: string | null
  ) => {
    const targetSopId = cand.recommendedSopId;
    const entry = cand.bestMatch.entry;
    const inferredSignals = inferEvidenceIdsFromFtirCode(entry.code);
    const isDanger =
      entry.nature === "treated" || entry.nature === "synthetic" || entry.nature === "simulant";

    if (!targetSopId) {
      // 無專屬 5 關 SOP（如石榴石／水晶／軟玉），帶入案件後引導至顯微包裹體或 FTIR 詳查
      updateCase((prev) => ({
        ...prev,
        gemCategory: cand.gemCategory,
        gemFreeText: `${cand.gemName}（FTIR 初判：${entry.code} ${cand.bestMatch.similarityPct}%）`,
        instrumentSignals: Array.from(new Set([...prev.instrumentSignals, ...inferredSignals])),
      }));
      flashToast(`已記錄 FTIR 初判「${cand.gemName}」，建議續以拉曼與顯微包裹體交叉確認！`);
      return;
    }

    const rawTargetSop =
      ANTI_OVERSIGHT_SOPS.find((s) => s.id === targetSopId) || ANTI_OVERSIGHT_SOPS[0];
    const targetSop = buildBranchAwareSop(rawTargetSop, branchId).sop;
    const fresh = createEmptyCase(targetSop.id);
    fresh.gemCategory = targetSop.gemCategory;
    fresh.caseNo = caseRef.current.caseNo;
    fresh.appraiser = caseRef.current.appraiser;
    fresh.gemFreeText = `FTIR 起手初判：${cand.gemName} (${cand.probabilityPct}%)`;
    fresh.instrumentSignals = inferredSignals;

    const ftirStepIndex = targetSop.steps.findIndex((st) => st.instrument.includes("FTIR"));
    if (ftirStepIndex >= 0) {
      const fStep = targetSop.steps[ftirStepIndex];
      fresh.stepDecisions[fStep.id] = isDanger
        ? "redflag"
        : entry.code === "DIA-T08" || entry.code === "DIA-T05"
        ? "need_retest"
        : "pass";
      fresh.stepNotes[fStep.id] = `起手 FTIR 自動判斷：${entry.code} ${entry.title}（吻合 ${cand.bestMatch.similarityPct}%｜${entry.treatmentLabel}）`;
      fresh.stepFtirMatch[fStep.id] = {
        code: entry.code,
        title: entry.title,
        similarityPct: cand.bestMatch.similarityPct,
      };
      if (photoDataUrl) {
        fresh.stepPhotos[fStep.id] = photoDataUrl;
      }
    }

    caseRef.current = fresh;
    setCaseData(fresh);
    saveActiveCase(fresh, instanceIdRef.current);

    // 跳至第一個尚未檢測的關卡（若 FTIR 是第 1 關，就會直接推進到第 2 關！）
    clearAutoAdvance();
    const nextIdx = targetSop.steps.findIndex(
      (st) => (fresh.stepDecisions[st.id] || "pending") === "pending"
    );
    const destIdx = nextIdx >= 0 ? nextIdx : 0;
    setNavDirection(1);
    setStepIdx(destIdx);
    setShowGuide(false);
    setShowFtirDrawer(false);
    setStage("step");
    window.scrollTo({ top: 0, behavior: "smooth" });
    flashToast(
      `已依 FTIR 進入「${cand.gemName}」破關並帶入光譜結果！現在請進行第 ${destIdx + 1} 關：${targetSop.steps[destIdx].instrument}`
    );
  };

  // 本關勾選／取消快選圖譜結果卡片（新勾選本關圖譜時自動絲滑跳往下一關；取消勾選留在原關）
  const toggleStepSignal = (stepId: string, signalId: string, allowAutoAdvance = true) => {
    const meta = signalMap.get(signalId);
    const wasSelected = caseRef.current.instrumentSignals.includes(signalId);
    updateCase((prev) => {
      const exists = prev.instrumentSignals.includes(signalId);
      const nextSignals = exists
        ? prev.instrumentSignals.filter((x) => x !== signalId)
        : [...prev.instrumentSignals, signalId];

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

    const activeStep = sop.steps[stepIdx];
    if (allowAutoAdvance && !wasSelected && stage === "step" && activeStep && stepId === activeStep.id) {
      if (stepIdx < sop.steps.length - 1) {
        flashToast(`已選取圖譜，自動進入第 ${stepIdx + 2} 關：${sop.steps[stepIdx + 1].instrument}`);
      } else {
        flashToast("已選取最後一關圖譜，進入綜合機率結算…");
      }
      scheduleAutoAdvance(stepIdx, 340);
    }
  };

  const setStepDecision = (stepId: string, decision: StepDecision) => {
    updateCase((prev) => ({
      ...prev,
      stepDecisions: { ...prev.stepDecisions, [stepId]: decision },
    }));

    const activeStep = sop.steps[stepIdx];
    if (decision !== "pending" && stage === "step" && activeStep && stepId === activeStep.id) {
      const label =
        decision === "pass" ? "通過" : decision === "need_retest" ? "待補測" : "紅旗異常";
      if (stepIdx < sop.steps.length - 1) {
        flashToast(`已標記「${label}」，自動進入第 ${stepIdx + 2} 關：${sop.steps[stepIdx + 1].instrument}`);
      } else {
        flashToast(`已標記「${label}」，進入綜合機率結算…`);
      }
      scheduleAutoAdvance(stepIdx, 300);
    }
  };

  const handleStepPhoto = async (stepId: string, file?: File) => {
    if (!file) return;
    const dataUrl = await compressImageFileToDataUrl(file, 900, 0.8);
    updateCase((prev) => ({
      ...prev,
      stepPhotos: { ...prev.stepPhotos, [stepId]: dataUrl },
    }));
    flashToast("已保存本關儀器實拍照片！");
  };

  // 在 FTIR 關卡內直接套用內嵌拍譜比對結果，並自動進下一關
  const handleApplyFtirToCurrentStep = (
    stepId: string,
    match: SpectrumMatchResult,
    photoDataUrl: string | null
  ) => {
    const entry = match.entry;
    const autoSignals = inferEvidenceIdsFromFtirCode(entry.code);
    const isDanger =
      entry.nature === "treated" || entry.nature === "synthetic" || entry.nature === "simulant";

    updateCase((prev) => ({
      ...prev,
      instrumentSignals: Array.from(new Set([...prev.instrumentSignals, ...autoSignals])),
      stepFtirMatch: {
        ...prev.stepFtirMatch,
        [stepId]: {
          code: entry.code,
          title: entry.title,
          similarityPct: match.similarityPct,
        },
      },
      stepDecisions: {
        ...prev.stepDecisions,
        [stepId]: isDanger
          ? "redflag"
          : entry.code === "DIA-T08" || entry.code === "DIA-T05"
          ? "need_retest"
          : "pass",
      },
      stepNotes: {
        ...prev.stepNotes,
        [stepId]: `FTIR 比對：${entry.code} ${entry.title}（吻合 ${match.similarityPct}%｜${entry.treatmentLabel}）`,
      },
      stepPhotos: photoDataUrl ? { ...prev.stepPhotos, [stepId]: photoDataUrl } : prev.stepPhotos,
    }));

    setShowFtirDrawer(false);
    flashToast(`已套用 ${entry.code}（${match.similarityPct}%）至本關，前進下一關！`);
    scheduleAutoAdvance(stepIdx, 360);
  };

  // 在顯微關卡採納六大實驗室比對結果，並自動滑入下一關或綜合結算頁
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
        [stepId]: `顯微實圖採納：${item.sourceLab || "Lotus"} ${item.id}（${item.gemZh}｜${item.originZh}｜${item.statusZh}，相似度 ${match.visualSimPct.toFixed(1)}%）`,
      },
    }));
    if (stepIdx < sop.steps.length - 1) {
      flashToast(`已採納 ${item.sourceLab || "Lotus"} ${item.id}，自動前往第 ${stepIdx + 2} 關！`);
    } else {
      flashToast(`已採納 ${item.sourceLab || "Lotus"} ${item.id}，自動進入綜合機率結算！`);
    }
    scheduleAutoAdvance(stepIdx, 380);
  };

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

  const copyFinalReport = async () => {
    const lines = [
      `【大千珠寶鑑定破關檢核報告】`,
      `檢測分店：${branch.name}（${branch.equipmentLabels.join(" / ")}）`,
      `品項 SOP：${sop.title}`,
      `合約／單號：${caseData.caseNo || "未填寫"} ｜ 鑑定師：${caseData.appraiser || "未填寫"}`,
      `完成進度：${verdict.completedSteps}/${verdict.totalSteps} 關（${verdict.completionPct}%）｜ 閘門狀態：${verdict.gateHeadline}`,
      `--------------------------------`,
      `【綜合機率評估】`,
      ...(verdict.hasAnyEvidence
        ? verdict.hypotheses.map(
            (h, i) => `${i + 1}. ${h.label}：${h.probabilityPct}%`
          )
        : ["尚無實測數據"]),
      ...(verdict.originHints.length > 0
        ? [`【產地參考】`, ...verdict.originHints.map((o) => `- ${o}`)]
        : []),
      `--------------------------------`,
      `【尚須補做／建議檢測】`,
      ...(verdict.recommendedTests.length > 0
        ? verdict.recommendedTests.map(
            (t) =>
              `- [${t.priority === "critical" ? "高危必補" : t.priority === "required" ? "必檢未完" : "進階建議"}] ${t.instrument}：${t.reason}`
          )
        : ["- 本流程必檢項目皆已完成"]),
      `--------------------------------`,
      `【逐關實測明細】`,
      ...sop.steps.map((st) => {
        const d = caseData.stepDecisions[st.id] || "pending";
        const tag =
          d === "pass"
            ? "[通過]"
            : d === "redflag"
            ? "[紅旗]"
            : d === "need_retest"
            ? "[待補測]"
            : "[未檢]";
        const note = caseData.stepNotes[st.id] ? ` — ${caseData.stepNotes[st.id]}` : "";
        return `${st.order}. ${tag} ${st.instrument}${note}`;
      }),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // 忽略剪貼簿權限
    }
  };

  if (!hydrated) {
    return <div className="codex-card p-6 text-sm">載入珠寶破關鑑定模式中...</div>;
  }

  const currentStep = sop.steps[stepIdx] || sop.steps[0];
  const currentCardMeta = GEM_QUEST_CARDS.find((c) => c.sopId === sop.id);
  const currentStepState = currentStep ? caseData.stepDecisions[currentStep.id] || "pending" : "pending";

  return (
    <div className="w-full max-w-3xl min-w-0 mx-auto space-y-3.5 sm:space-y-4 pb-20 lg:pb-8 overflow-x-clip">
      {/* 輕量浮動提示條（彈簧由上方柔和滑入） */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            key={toastMsg}
            initial={{ opacity: 0, y: -18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -14, scale: 0.96 }}
            transition={QUEST_SPRING}
            className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[92vw] max-w-md px-4 py-2.5 border text-xs sm:text-sm font-bold shadow-sm flex items-center gap-2 pointer-events-none"
            style={{
              background: "var(--primary-bg)",
              color: "var(--primary-text)",
              borderColor: "var(--primary-bg)",
            }}
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="leading-snug">{toastMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================== 頂層階段方向感知物理滑動過場 ==================== */}
      <AnimatePresence mode="wait" custom={navDirection} initial={false}>
      {/* ==================== STAGE 0：開局雙路徑（選寶石破關 OR 拍 FTIR 定種） ==================== */}
      {stage === "start" && (
        <motion.div
          key="stage-start"
          custom={navDirection}
          variants={stageSlideVariants}
          initial="enter"
          animate="center"
          exit="exit"
          className="space-y-4"
        >
          {/* 頂部精簡品牌導言 */}
          <section className="codex-card p-4 sm:p-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="codex-badge codex-badge-success !text-[11px]">
                手機單手破關模式 · 免 API Key
              </span>
              <Link href="/codex" className="text-xs font-semibold underline" style={{ color: "var(--muted)" }}>
                查 6 大儀器專論 →
              </Link>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              開始珠寶防漏破關鑑定
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed" style={{ color: "var(--text-soft)" }}>
              選好分店與寶石後，系統會只列出<strong>本店實際擁有的儀器</strong>並一步步引導檢核；若一開始不確定品項，也能直接拍 <strong>FTIR 圖譜</strong> 讓系統協助判斷。
            </p>
          </section>

          {/* 分店設備配置選擇器（延吉店 / 吉林店 / 台中店） */}
          <BranchSelectorBar
            branchId={branchId}
            onChange={handleBranchChange}
            layoutPrefix="quest-start"
          />

          {/* 若本機有進行中的案件，優先顯示一鍵繼續 */}
          {verdict.hasAnyEvidence && (
            <section
              className="codex-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{
                background: "var(--surface-2)",
                borderLeftWidth: "4px",
                borderLeftColor: "var(--text)",
              }}
            >
              <div className="space-y-0.5">
                <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                  尚有進行中之鑑定案件
                </div>
                <div className="font-bold text-base">
                  {currentCardMeta?.shortName || sop.title}
                  {caseData.caseNo ? ` · #${caseData.caseNo}` : ""}
                </div>
                <div className="text-xs" style={{ color: "var(--muted)" }}>
                  已完成 {verdict.completedSteps}/{verdict.totalSteps} 關（通過 {verdict.passCount} · 紅旗 {verdict.redflagCount} · 證據 {caseData.instrumentSignals.length} 項）
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={resumeActiveQuest}
                  className="codex-btn-primary min-h-11 flex-1 sm:flex-initial text-sm"
                >
                  <Play className="w-4 h-4" />
                  <span>繼續破關</span>
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={goToVerdict}
                  className="codex-btn-outline min-h-11 text-xs"
                >
                  看機率
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={resetAll}
                  className="codex-btn-outline min-h-11 !px-2.5 text-xs"
                  title="清空重來"
                >
                  <RotateCcw className="w-4 h-4" />
                </motion.button>
              </div>
            </section>
          )}

          {/* 路徑 B：不確定是什麼寶石 → 直接拍 FTIR 協助判斷 */}
          <section
            className="codex-card p-4 sm:p-5 space-y-3"
            style={{ borderLeftWidth: "4px", borderLeftColor: "var(--info)" }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <span className="codex-badge codex-badge-info !text-[11px]">
                  路徑 1 · 未知寶石起手
                </span>
                <h2 className="text-base sm:text-lg font-bold">
                  不確定是什麼寶石？直接拍 FTIR 圖譜幫我判斷
                </h2>
                <p className="text-xs sm:text-sm" style={{ color: "var(--text-soft)" }}>
                  拍下 FTIR 螢幕（或匯入 .csv/.dpt），系統立刻與 98 張權威標準譜比對、算出最可能寶石機率，點一下自動帶入該寶石的後續破關 SOP！
                </p>
              </div>
            </div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.975 }}
              onClick={goToUnknownFtir}
              className="codex-btn-primary w-full min-h-12 text-sm sm:text-base"
            >
              <Camera className="w-5 h-5" />
              <span>拍攝／上傳 FTIR 圖譜，由系統協助判斷</span>
              <ArrowRight className="w-4 h-4" />
            </motion.button>
          </section>

          {/* 路徑 A：已知／初步認定寶石 → 大按鈕卡片九宮格直接破關 */}
          <section className="codex-card p-4 sm:p-5 space-y-3.5">
            <div className="space-y-1">
              <span className="codex-badge !text-[11px]">
                路徑 2 · 已知或宣稱品項起手
              </span>
              <h2 className="text-base sm:text-lg font-bold">
                選擇您認定的寶石，開始逐關破關排查
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {GEM_QUEST_CARDS.map((card, cardIdx) => {
                const rawSop = ANTI_OVERSIGHT_SOPS.find((s) => s.id === card.sopId);
                const stepCount = rawSop ? buildBranchAwareSop(rawSop, branchId).sop.steps.length : 0;
                return (
                  <motion.button
                    key={card.sopId}
                    type="button"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ ...QUEST_SPRING, delay: cardIdx * 0.022 }}
                    whileTap={{ scale: 0.965 }}
                    onClick={() => startQuestWithSop(card.sopId)}
                    className="text-left p-3.5 border transition-colors cursor-pointer flex flex-col justify-between gap-2 min-h-[96px]"
                    style={{
                      background: "var(--surface)",
                      borderColor: "var(--border-strong)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ background: card.dotColor }}
                      />
                      <span className="text-[11px] font-mono font-bold" style={{ color: "var(--muted)" }}>
                        共 {stepCount} 關
                      </span>
                    </div>
                    <div>
                      <div className="font-bold text-[15px] leading-snug">{card.shortName}</div>
                      <div className="text-[11px] mt-0.5 leading-snug" style={{ color: "var(--muted)" }}>
                        {card.subLabel}
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </div>

            {/* 選填案件單號／鑑定師（平滑高度展開，不干擾主選單） */}
            <div className="pt-2 border-t" style={{ borderColor: "var(--border)" }}>
              <button
                type="button"
                onClick={() => setShowCaseMeta((v) => !v)}
                className="text-xs font-semibold flex items-center gap-1 cursor-pointer"
                style={{ color: "var(--muted)" }}
              >
                {showCaseMeta ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                <span>選填合約單號、鑑定師姓名或宣稱備註（進關後亦可隨時補填）</span>
              </button>
              <AnimatePresence initial={false}>
                {showCaseMeta && (
                  <motion.div
                    key="case-meta"
                    variants={accordionVariants}
                    initial="collapsed"
                    animate="expanded"
                    exit="collapsed"
                    className="overflow-hidden"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-2.5">
                      <input
                        type="text"
                        value={caseData.caseNo}
                        onChange={(e) => updateCase((prev) => ({ ...prev, caseNo: e.target.value }))}
                        placeholder="合約／單號（如 01A2612005）"
                        className="codex-input text-sm font-mono"
                      />
                      <input
                        type="text"
                        value={caseData.appraiser}
                        onChange={(e) => updateCase((prev) => ({ ...prev, appraiser: e.target.value }))}
                        placeholder="鑑定師姓名"
                        className="codex-input text-sm"
                      />
                      <input
                        type="text"
                        value={caseData.gemFreeText}
                        onChange={(e) => updateCase((prev) => ({ ...prev, gemFreeText: e.target.value }))}
                        placeholder="宣稱備註（如：緬甸無燒）"
                        className="codex-input text-sm"
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </section>
        </motion.div>
      )}

      {/* ==================== STAGE 0-B：未知寶石 FTIR 拍攝定種關 ==================== */}
      {stage === "unknown_ftir" && (
        <motion.div
          key="stage-unknown-ftir"
          custom={navDirection}
          variants={stageSlideVariants}
          initial="enter"
          animate="center"
          exit="exit"
          className="space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={goToStart}
              className="codex-btn-outline !py-2 !px-3 text-xs"
            >
              <ArrowLeft className="w-4 h-4" /> 返回開局重選
            </motion.button>
            <span className="codex-badge codex-badge-info !text-[11px]">
              全法典 98 張光譜自動比對
            </span>
          </div>

          <section className="codex-card p-4 sm:p-5 space-y-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--info)" }}>
                STEP 0 · 未知寶石定種助手
              </div>
              <h1 className="text-lg sm:text-xl font-bold mt-0.5">
                拍攝 FTIR 儀器螢幕，協助判斷最可能品項
              </h1>
              <p className="text-xs sm:text-sm mt-1" style={{ color: "var(--text-soft)" }}>
                拍完照後在圖上點「左刻度」與「右刻度」兩點，系統會立即比對並列出最可能寶石與處理徵兆，點選任一候選即可直接進入專屬破關！
              </p>
            </div>

            <InlineFtirCapture
              gemFilter="all"
              isUnknownMode
              onSelectUnknownCandidate={handleSelectUnknownCandidate}
            />
          </section>
        </motion.div>
      )}

      {/* ==================== STAGE 1..N：單關專注破關畫面 ==================== */}
      {stage === "step" && currentStep && (
        <motion.div
          key="stage-step-shell"
          custom={navDirection}
          variants={stageSlideVariants}
          initial="enter"
          animate="center"
          exit="exit"
          className="space-y-3.5"
        >
          {/* 頂部：品項標頭 ＋ 絲滑進度條 ＋ 液態滑塊關卡膠囊列（切關不閃動） */}
          <section className="codex-card p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={goToStart}
                  className="codex-btn-outline !py-1.5 !px-2.5 text-xs shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> 換寶石
                </motion.button>
                <div className="min-w-0">
                  <div className="font-bold text-sm sm:text-base truncate">
                    {currentCardMeta?.shortName || sop.title}
                  </div>
                  <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                    已完成 {verdict.completedSteps}/{verdict.totalSteps} 關 · 累積 {caseData.instrumentSignals.length} 項證據
                  </div>
                </div>
              </div>

              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={goToVerdict}
                className="codex-btn-outline !py-1.5 !px-2.5 text-xs shrink-0"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>看機率</span>
              </motion.button>
            </div>

            {/* 物理彈簧總進度細條 */}
            <div className="w-full h-1 overflow-hidden" style={{ background: "var(--surface-3)" }}>
              <motion.div
                className="h-full"
                initial={false}
                animate={{
                  width: `${Math.max(
                    Math.round(((stepIdx + 1) / sop.steps.length) * 100),
                    verdict.completionPct
                  )}%`,
                }}
                transition={PILL_SPRING}
                style={{
                  background: verdict.redflagCount > 0 ? "var(--danger)" : "var(--text)",
                }}
              />
            </div>

            {/* 橫向可滑動關卡節點條（含 layoutId 液態跟隨滑塊＋自動捲到中央） */}
            <LayoutGroup id="quest-step-pills">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {sop.steps.map((st, idx) => {
                  const d = caseData.stepDecisions[st.id] || "pending";
                  const isCurrent = idx === stepIdx;
                  return (
                    <button
                      key={st.id}
                      ref={(el) => {
                        stepPillRefs.current[idx] = el;
                      }}
                      type="button"
                      onClick={() => goToStep(idx)}
                      className="relative px-2.5 py-1.5 border text-xs font-bold shrink-0 inline-flex items-center gap-1 cursor-pointer transition-colors overflow-hidden"
                      style={{
                        background: isCurrent
                          ? "transparent"
                          : d === "pass"
                          ? "var(--success-bg)"
                          : d === "redflag"
                          ? "var(--danger-bg)"
                          : d === "need_retest"
                          ? "var(--warn-bg)"
                          : "var(--surface)",
                        color: isCurrent
                          ? "var(--primary-text)"
                          : d === "pass"
                          ? "var(--success)"
                          : d === "redflag"
                          ? "var(--danger)"
                          : d === "need_retest"
                          ? "var(--warn)"
                          : "var(--muted)",
                        borderColor: isCurrent
                          ? "var(--primary-bg)"
                          : d === "pass"
                          ? "var(--success-border)"
                          : d === "redflag"
                          ? "var(--danger-border)"
                          : d === "need_retest"
                          ? "var(--warn-border)"
                          : "var(--border-strong)",
                      }}
                    >
                      {isCurrent && (
                        <motion.span
                          layoutId="quest-active-step-pill"
                          transition={PILL_SPRING}
                          className="absolute inset-0 z-0"
                          style={{ background: "var(--primary-bg)" }}
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-1">
                        <span>{st.order}.</span>
                        <span>
                          {st.instrument
                            .replace(" 螢光/磷光", "")
                            .replace(" 綠光拉曼/PL", "拉曼")
                            .replace(" 紅光拉曼", "拉曼")
                            .replace(" 光致發光", "")
                            .replace(" 鑽石初篩", "")
                            .replace(" (365/254nm)", "")
                            .replace(" 濾色鏡", "")
                            .replace("/光學", "")}
                        </span>
                        {d === "pass" && <CheckCircle2 className="w-3 h-3" />}
                        {d === "redflag" && <XCircle className="w-3 h-3" />}
                        {d === "need_retest" && <Clock className="w-3 h-3" />}
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={goToVerdict}
                  className="px-2.5 py-1.5 border text-xs font-bold shrink-0 inline-flex items-center gap-1 cursor-pointer"
                  style={{
                    background: "var(--surface-2)",
                    borderColor: "var(--border-strong)",
                    color: "var(--text)",
                  }}
                >
                  <ShieldCheck className="w-3 h-3" /> 結算
                </button>
              </div>
            </LayoutGroup>

            {/* 精簡分店快速切換列 */}
            <BranchSelectorBar
              compact
              branchId={branchId}
              onChange={handleBranchChange}
              layoutPrefix="quest-step"
            />
          </section>

          {/* 吉林／台中店專屬：已隱藏無配置儀器 ＋ 協助告知「本店可用哪些設備替代」 */}
          {branchId !== "yanji" && plan.canUseGuidance.length > 0 && (
            <section
              className="codex-card overflow-hidden"
              style={{ borderLeftWidth: "4px", borderLeftColor: "var(--info)" }}
            >
              <button
                type="button"
                onClick={() => setShowBranchGuide((v) => !v)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
                style={{ background: "var(--info-bg)" }}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-bold" style={{ color: "var(--info)" }}>
                    {branch.shortName}專屬替代協助 · 已自動略過本店無配置儀器（{plan.hiddenInstruments.join("、")}）
                  </div>
                  <div className="text-xs font-semibold truncate mt-0.5" style={{ color: "var(--text)" }}>
                    點此查看「{branch.shortName}可以用哪些儀器替代」與何時轉送延吉店
                  </div>
                </div>
                <span className="text-xs font-bold shrink-0 inline-flex items-center gap-0.5" style={{ color: "var(--info)" }}>
                  {showBranchGuide ? "收合" : "查看替代"}
                  {showBranchGuide ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </span>
              </button>
              <AnimatePresence initial={false}>
                {showBranchGuide && (
                  <motion.div
                    key="branch-guide-body"
                    variants={accordionVariants}
                    initial="collapsed"
                    animate="expanded"
                    exit="collapsed"
                    className="overflow-hidden border-t"
                    style={{ borderColor: "var(--border)", background: "var(--surface)" }}
                  >
                    <div className="p-3.5 space-y-2.5 text-xs">
                      <div className="space-y-1">
                        <div className="font-bold" style={{ color: "var(--success)" }}>
                          {branch.shortName}現有儀器可這樣替代排查：
                        </div>
                        <ul className="list-disc pl-4 space-y-1 leading-relaxed" style={{ color: "var(--text-soft)" }}>
                          {plan.canUseGuidance.map((line, i) => (
                            <li key={i}>{line}</li>
                          ))}
                        </ul>
                      </div>
                      {plan.transferToYanjiTriggers.length > 0 && (
                        <div
                          className="p-2.5 border space-y-1"
                          style={{ background: "var(--warn-bg)", borderColor: "var(--warn-border)" }}
                        >
                          <div className="font-bold" style={{ color: "var(--warn)" }}>
                            何時超過本店極限、須調件送【延吉店】複檢：
                          </div>
                          {plan.transferToYanjiTriggers.map((tr, i) => (
                            <p key={i} className="leading-relaxed">{tr}</p>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          )}

          {/* 即時可能性與防漏注意提示卡片（只要前面有任一儀器結果，免拍照片就即時給出可能性與注意事項！） */}
          <AnimatePresence initial={false}>
            {verdict.hasAnyEvidence && verdict.hypotheses.length > 0 && (() => {
              const topHyp = verdict.hypotheses[0];
              const isDanger = topHyp.risk === "danger" || verdict.redflagCount > 0;
              const isWarn = !isDanger && topHyp.risk === "caution";
              const accentColor = isDanger
                ? "var(--danger)"
                : isWarn
                ? "var(--warn)"
                : "var(--success)";
              return (
                <motion.section
                  key="live-insights-banner"
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={QUEST_SPRING}
                  className="codex-card overflow-hidden"
                  style={{
                    borderLeftWidth: "4px",
                    borderLeftColor: accentColor,
                    background: isDanger ? "var(--danger-bg)" : "var(--surface)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setShowLiveInsights((v) => !v)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                        <span style={{ color: accentColor }}>
                          {isDanger ? "🚨 即時風險判讀" : "即時可能性推估（免拍照即算）"}
                        </span>
                        <span className="codex-badge !text-[10px] !py-0">
                          已過 {verdict.completedSteps}/{verdict.totalSteps} 關
                        </span>
                        {verdict.recommendedTests.length > 0 && (
                          <span className="codex-badge codex-badge-warn !text-[10px] !py-0">
                            尚有 {verdict.recommendedTests.length} 項必注意
                          </span>
                        )}
                      </div>
                      <div className="text-sm sm:text-base font-extrabold truncate">
                        {topHyp.label}
                        <span className="font-mono ml-1.5" style={{ color: accentColor }}>
                          {topHyp.probabilityPct}%
                        </span>
                        {verdict.hypotheses[1] && (
                          <span className="text-xs font-semibold ml-2" style={{ color: "var(--muted)" }}>
                            次高：{verdict.hypotheses[1].label} {verdict.hypotheses[1].probabilityPct}%
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 text-xs font-bold shrink-0" style={{ color: "var(--muted)" }}>
                      <span>{showLiveInsights ? "收合" : "展開明細"}</span>
                      {showLiveInsights ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </div>
                  </button>

                  {/* 常駐一行高危防漏重點提示（不展開也一眼看見還要注意什麼！） */}
                  <div
                    className="px-3.5 py-2 border-t text-xs flex items-start gap-1.5 leading-snug"
                    style={{
                      borderColor: "var(--border)",
                      background: "var(--warn-bg)",
                      color: "var(--text)",
                    }}
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: "var(--warn)" }} />
                    <span>
                      <strong style={{ color: "var(--warn)" }}>請注意：</strong>
                      {liveWatchouts[liveWatchouts.length - 1] || sop.criticalWarning}
                    </span>
                  </div>

                  {/* 展開後：平滑高度展開完整機率條 ＋ 全部注意事項 ＋ 尚未檢測清單 */}
                  <AnimatePresence initial={false}>
                    {showLiveInsights && (
                      <motion.div
                        key="live-insights-body"
                        variants={accordionVariants}
                        initial="collapsed"
                        animate="expanded"
                        exit="collapsed"
                        className="overflow-hidden border-t"
                        style={{ borderColor: "var(--border)", background: "var(--surface)" }}
                      >
                        <div className="p-3.5 space-y-3">
                          <div className="space-y-1.5">
                            {verdict.hypotheses.map((h) => {
                              const c =
                                h.risk === "danger"
                                  ? "var(--danger)"
                                  : h.risk === "caution"
                                  ? "var(--warn)"
                                  : "var(--success)";
                              return (
                                <div key={h.id} className="space-y-1 text-xs">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-bold">{h.label}</span>
                                    <span className="font-mono font-bold" style={{ color: c }}>
                                      {h.probabilityPct}%
                                    </span>
                                  </div>
                                  <div className="w-full h-1.5 overflow-hidden" style={{ background: "var(--surface-3)" }}>
                                    <motion.div
                                      className="h-full"
                                      initial={{ width: 0 }}
                                      animate={{ width: `${h.probabilityPct}%` }}
                                      transition={PILL_SPRING}
                                      style={{ background: c }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {verdict.originHints.length > 0 && (
                            <div className="codex-panel p-2.5 text-xs space-y-0.5">
                              <div className="font-bold" style={{ color: "var(--info)" }}>產地線索：</div>
                              {verdict.originHints.map((o, i) => (
                                <div key={i}>• {o}</div>
                              ))}
                            </div>
                          )}

                          <div className="space-y-1 text-xs">
                            <div className="font-bold" style={{ color: "var(--warn)" }}>
                              本品項還須特別注意排查：
                            </div>
                            <ul className="list-disc pl-4 space-y-1 leading-relaxed" style={{ color: "var(--text-soft)" }}>
                              {liveWatchouts.map((tip, i) => (
                                <li key={i}>{tip}</li>
                              ))}
                            </ul>
                          </div>

                          {verdict.recommendedTests.length > 0 && (
                            <div className="space-y-1.5 text-xs">
                              <div className="font-bold" style={{ color: "var(--danger)" }}>
                                接下來還沒做／建議補檢項目：
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {verdict.recommendedTests.map((t, i) => {
                                  const tIdx = t.stepId ? sop.steps.findIndex((s) => s.id === t.stepId) : -1;
                                  return tIdx >= 0 ? (
                                    <button
                                      key={i}
                                      type="button"
                                      onClick={() => {
                                        setShowLiveInsights(false);
                                        goToStep(tIdx);
                                      }}
                                      className="codex-btn-outline !py-1 !px-2 text-[11px]"
                                    >
                                      去測：{t.instrument} →
                                    </button>
                                  ) : (
                                    <span key={i} className="codex-badge codex-badge-warn !text-[11px]">
                                      進階：{t.instrument}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.section>
              );
            })()}
          </AnimatePresence>

          {/* 當前關卡焦點卡片（方向感知水平物理彈簧過場） */}
          <AnimatePresence mode="wait" custom={navDirection} initial={false}>
            {(() => {
              const isFtirStep = currentStep.instrument.includes("FTIR");
              const isMicroStep = currentStep.instrument === "顯微鏡/光學";
              const quickSignalIds = SOP_STEP_QUICK_SIGNALS[currentStep.id] || [];
              const quickMetas = quickSignalIds
                .map((id) => signalMap.get(id))
                .filter((m): m is NonNullable<typeof m> => Boolean(m));
              const stepPhoto = caseData.stepPhotos[currentStep.id];
              const ftirSummary = caseData.stepFtirMatch[currentStep.id];

              return (
                <motion.section
                  key={currentStep.id}
                  custom={navDirection}
                  variants={stageSlideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  className="codex-card p-4 sm:p-5 space-y-4"
                  style={{
                    borderTopWidth: "4px",
                    borderTopColor:
                      currentStepState === "pass"
                        ? "var(--success)"
                        : currentStepState === "redflag"
                        ? "var(--danger)"
                        : currentStepState === "need_retest"
                        ? "var(--warn)"
                        : "var(--text)",
                  }}
                >
                  {/* 關卡指令標頭 */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="font-mono font-bold text-xs px-2 py-0.5 border"
                          style={{ borderColor: "var(--text)" }}
                        >
                          第 {currentStep.order} / {sop.steps.length} 關
                        </span>
                        <span className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
                          依據：{currentStep.authoritySource}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowGuide((v) => !v)}
                        className="codex-btn-outline !py-1 !px-2.5 text-xs"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>{showGuide ? "收合標準" : "怎麼測 / 紅旗標準"}</span>
                        {showGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--info)" }}>
                          現在請上機檢測
                        </span>
                        {currentStep.branchSubstituteNote && (
                          <span className="codex-badge codex-badge-info !text-[10.5px] !py-0">
                            {branch.shortName}替代關卡：{currentStep.branchSubstituteNote}
                          </span>
                        )}
                      </div>
                      <h1 className="text-xl sm:text-2xl font-bold mt-0.5">
                        {currentStep.instrument}
                      </h1>
                      <p className="text-sm font-semibold mt-1" style={{ color: "var(--text-soft)" }}>
                        {currentStep.title}
                      </p>
                    </div>

                    {/* 一句話操作指令 */}
                    <div className="codex-panel p-3 text-xs sm:text-sm leading-relaxed" style={{ color: "var(--text-soft)" }}>
                      <strong style={{ color: "var(--text)" }}>操作指令：</strong>
                      {renderFormattedText(currentStep.howToCheck)}
                    </div>

                    {/* 展開版：通過標準 vs 紅旗警訊（平滑高度展開） */}
                    <AnimatePresence initial={false}>
                      {showGuide && (
                        <motion.div
                          key="step-guide-panel"
                          variants={accordionVariants}
                          initial="collapsed"
                          animate="expanded"
                          exit="collapsed"
                          className="overflow-hidden"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs sm:text-sm pt-0.5">
                            <div
                              className="p-3 border"
                              style={{ background: "var(--success-bg)", borderColor: "var(--success-border)" }}
                            >
                              <div className="font-bold mb-1" style={{ color: "var(--success)" }}>
                                通過標準（天然無異狀）
                              </div>
                              <p className="leading-relaxed">{renderFormattedText(currentStep.passCriteria)}</p>
                            </div>
                            <div
                              className="p-3 border"
                              style={{ background: "var(--danger-bg)", borderColor: "var(--danger-border)" }}
                            >
                              <div className="font-bold mb-1" style={{ color: "var(--danger)" }}>
                                紅旗警訊（禁止放行！）
                              </div>
                              <p className="leading-relaxed">{renderFormattedText(currentStep.redFlagCriteria)}</p>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* === 儀器專屬拍照／自動比對輔助區 === */}
                  {!isMicroStep && (
                    <div className="border p-3.5 space-y-3" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
                      <input
                        ref={camInputRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={(e) => {
                          handleStepPhoto(currentStep.id, e.target.files?.[0]);
                          e.target.value = "";
                        }}
                        className="hidden"
                      />
                      <input
                        ref={albumInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          handleStepPhoto(currentStep.id, e.target.files?.[0]);
                          e.target.value = "";
                        }}
                        className="hidden"
                      />

                      {isFtirStep ? (
                        <div className="space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.97 }}
                              onClick={() => setShowFtirDrawer((v) => !v)}
                              className="codex-btn-primary min-h-11 text-sm"
                            >
                              <Camera className="w-4 h-4" />
                              <span>
                                {showFtirDrawer ? "收合 FTIR 拍譜自動比對" : "拍 FTIR 螢幕／匯入檔自動判讀"}
                              </span>
                            </motion.button>
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.97 }}
                              onClick={() => camInputRef.current?.click()}
                              className="codex-btn-outline min-h-11 text-sm"
                            >
                              <Upload className="w-4 h-4" />
                              <span>僅拍儀器畫面留底</span>
                            </motion.button>
                          </div>

                          <AnimatePresence initial={false}>
                            {showFtirDrawer && (
                              <motion.div
                                key="ftir-drawer"
                                variants={accordionVariants}
                                initial="collapsed"
                                animate="expanded"
                                exit="collapsed"
                                className="overflow-hidden"
                              >
                                <div className="pt-2 border-t" style={{ borderColor: "var(--border)" }}>
                                  <InlineFtirCapture
                                    gemFilter={sop.gemCategory}
                                    defaultMode={currentStep.instrument.includes("反射") ? "reflectance" : "transmittance"}
                                    onApplyMatchToStep={(m, photo) =>
                                      handleApplyFtirToCurrentStep(currentStep.id, m, photo)
                                    }
                                  />
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.97 }}
                            onClick={() => camInputRef.current?.click()}
                            className="codex-btn-primary min-h-11 text-xs sm:text-sm"
                          >
                            <Camera className="w-4 h-4" />
                            <span>拍{currentStep.instrument.split(" ")[0]}螢幕</span>
                          </motion.button>
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.97 }}
                            onClick={() => albumInputRef.current?.click()}
                            className="codex-btn-outline min-h-11 text-xs sm:text-sm"
                          >
                            <Upload className="w-4 h-4" />
                            <span>相簿選截圖</span>
                          </motion.button>
                        </div>
                      )}

                      {ftirSummary && (
                        <div className="codex-panel p-2.5 text-xs flex items-center justify-between gap-2">
                          <span>
                            <strong>已套用 FTIR 自動比對：</strong>
                            <span className="font-mono font-bold">{ftirSummary.code}</span>（吻合 {ftirSummary.similarityPct}%）
                          </span>
                          <Link href={`/ftir?code=${ftirSummary.code}`} className="underline font-bold shrink-0">
                            大圖 →
                          </Link>
                        </div>
                      )}

                      {stepPhoto && (
                        <div className="flex items-center gap-3 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxSrc({
                                title: `第 ${currentStep.order} 關 · ${currentStep.instrument}`,
                                src: stepPhoto,
                              })
                            }
                            className="w-28 h-20 border bg-black shrink-0 overflow-hidden relative cursor-pointer"
                            style={{ borderColor: "var(--border-strong)" }}
                          >
                            <img src={stepPhoto} alt="儀器實拍" className="w-full h-full object-contain" />
                            <span className="absolute bottom-1 right-1 bg-black/75 text-white text-[10px] px-1 inline-flex items-center gap-0.5">
                              <Eye className="w-2.5 h-2.5" /> 放大
                            </span>
                          </button>
                          <div className="text-xs space-y-1 flex-1">
                            <div className="font-bold">已保存本關實拍照片</div>
                            <button
                              type="button"
                              onClick={() =>
                                updateCase((prev) => {
                                  const nextPhotos = { ...prev.stepPhotos };
                                  delete nextPhotos[currentStep.id];
                                  return { ...prev, stepPhotos: nextPhotos };
                                })
                              }
                              className="text-xs underline inline-flex items-center gap-1 cursor-pointer"
                              style={{ color: "var(--danger)" }}
                            >
                              <Trash2 className="w-3 h-3" /> 移除照片
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* === 主角區：直接對照點選標準圖譜結果卡片（點選後自動進入下一關） === */}
                  {quickMetas.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="text-xs sm:text-sm font-bold">
                        對照您的儀器畫面，直接點選最相符的結果（點選後將自動前往下一關；取消勾選會留在原關）：
                      </div>
                      <div className="grid grid-cols-1 gap-3">
                        {quickMetas.map((meta) => (
                          <SignalSpectrumCard
                            key={meta.id}
                            signal={meta}
                            gemCategory={sop.gemCategory}
                            active={caseData.instrumentSignals.includes(meta.id)}
                            onToggle={() => toggleStepSignal(currentStep.id, meta.id)}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* === 顯微鏡關卡：直接內嵌 V2 六大實驗室多張顯微自動判讀器 === */}
                  {isMicroStep && (
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2 text-sm font-bold">
                        <Microscope className="w-4 h-4" />
                        <span>拍攝顯微包裹體（自動矯正過亮／過暗／目鏡黑圈，比對六大實驗室 2,466 張原圖）</span>
                      </div>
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
                          const ownerStep = sop.steps.find((st) =>
                            (SOP_STEP_QUICK_SIGNALS[st.id] || []).includes(sigId)
                          );
                          if (ownerStep) {
                            toggleStepSignal(ownerStep.id, sigId, false);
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
                          updateCase((prev) => ({ ...prev, instrumentSignals: [] }))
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
                        onAdoptLotusMatch={(m) => handleAdoptInclusion(currentStep.id, m)}
                        embeddedInSop
                        activeSopId={sop.id}
                        stepDecisions={caseData.stepDecisions}
                        branchId={branchId}
                        sopProgressLabel={`已同步前面進度（${branch.shortName}）：通過 ${verdict.passCount}/${verdict.totalSteps} 關 · 紅旗 ${verdict.redflagCount} 關 · 證據 ${caseData.instrumentSignals.length} 項`}
                      />
                    </div>
                  )}

                  {/* 本關手動三態判定 ＋ 備註（點選任一判定皆自動進入下一關） */}
                  <div className="pt-3 border-t space-y-2.5" style={{ borderColor: "var(--border)" }}>
                    <div className="text-xs font-bold" style={{ color: "var(--muted)" }}>
                      本關結論判定（點選「通過 / 待補測 / 紅旗異常」後自動滑進下一關）：
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        onClick={() => setStepDecision(currentStep.id, "pass")}
                        className="min-h-11 px-2 text-xs sm:text-sm font-bold border inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                        style={{
                          background: currentStepState === "pass" ? "var(--success)" : "var(--surface)",
                          color: currentStepState === "pass" ? "#ffffff" : "var(--success)",
                          borderColor: "var(--success-border)",
                        }}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>通過</span>
                      </motion.button>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        onClick={() => setStepDecision(currentStep.id, "need_retest")}
                        className="min-h-11 px-2 text-xs sm:text-sm font-bold border inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                        style={{
                          background: currentStepState === "need_retest" ? "var(--warn)" : "var(--surface)",
                          color: currentStepState === "need_retest" ? "#ffffff" : "var(--warn)",
                          borderColor: "var(--warn-border)",
                        }}
                      >
                        <Clock className="w-4 h-4" />
                        <span>待補測</span>
                      </motion.button>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        onClick={() => setStepDecision(currentStep.id, "redflag")}
                        className="min-h-11 px-2 text-xs sm:text-sm font-bold border inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                        style={{
                          background: currentStepState === "redflag" ? "var(--danger)" : "var(--surface)",
                          color: currentStepState === "redflag" ? "#ffffff" : "var(--danger)",
                          borderColor: "var(--danger-border)",
                        }}
                      >
                        <XCircle className="w-4 h-4" />
                        <span>紅旗異常</span>
                      </motion.button>
                    </div>

                    <input
                      type="text"
                      value={caseData.stepNotes[currentStep.id] || ""}
                      onChange={(e) =>
                        updateCase((prev) => ({
                          ...prev,
                          stepNotes: { ...prev.stepNotes, [currentStep.id]: e.target.value },
                        }))
                      }
                      placeholder="選填本關實測數據或異常備註..."
                      className="codex-input text-sm"
                    />

                    {currentStep.relatedFtirCodes && currentStep.relatedFtirCodes.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px]" style={{ color: "var(--muted)" }}>
                          法典標準譜：
                        </span>
                        {currentStep.relatedFtirCodes.slice(0, 5).map((code) => (
                          <Link
                            key={code}
                            href={`/ftir?code=${encodeURIComponent(code)}`}
                            className="codex-badge font-mono !text-[11px] hover:underline"
                          >
                            <Activity className="w-3 h-3" /> {code}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                </motion.section>
              );
            })()}
          </AnimatePresence>
        </motion.div>
      )}

      {/* ==================== FINAL STAGE：綜合機率推估 ＋ 還需要做什麼檢測 ==================== */}
      {stage === "verdict" && (
        <motion.div
          key="stage-verdict"
          custom={navDirection}
          variants={stageSlideVariants}
          initial="enter"
          animate="center"
          exit="exit"
          className="space-y-4"
        >
          {/* 頂部回退列 */}
          <div className="flex items-center justify-between gap-2 print:hidden">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => goToStep(sop.steps.length - 1, -1)}
              className="codex-btn-outline !py-2 !px-3 text-xs"
            >
              <ArrowLeft className="w-4 h-4" /> 回到關卡調整
            </motion.button>
            <Link href="/checklist" className="codex-btn-outline !py-2 !px-3 text-xs">
              <ListChecks className="w-3.5 h-3.5" /> 切換全表 SOP
            </Link>
          </div>

          {/* 1. 總放行閘門狀態 */}
          <section
            className="codex-card p-5 space-y-3"
            style={{
              background:
                verdict.gateStatus === "cleared"
                  ? "var(--success-bg)"
                  : verdict.gateStatus === "blocked_redflag"
                  ? "var(--danger-bg)"
                  : "var(--surface)",
              borderColor:
                verdict.gateStatus === "cleared"
                  ? "var(--success-border)"
                  : verdict.gateStatus === "blocked_redflag"
                  ? "var(--danger-border)"
                  : "var(--border-strong)",
              borderLeftWidth: "5px",
            }}
          >
            <div className="flex items-start gap-3">
              {verdict.gateStatus === "cleared" ? (
                <ShieldCheck className="w-7 h-7 shrink-0" style={{ color: "var(--success)" }} />
              ) : (
                <ShieldAlert
                  className="w-7 h-7 shrink-0"
                  style={{
                    color: verdict.gateStatus === "blocked_redflag" ? "var(--danger)" : "var(--warn)",
                  }}
                />
              )}
              <div className="space-y-1 flex-1">
                <div className="text-xs font-bold" style={{ color: "var(--muted)" }}>
                  {branch.shortName} · {currentCardMeta?.shortName || sop.title} · 綜合鑑定結算
                </div>
                <h1
                  className="text-lg sm:text-xl font-bold"
                  style={{
                    color:
                      verdict.gateStatus === "cleared"
                        ? "var(--success)"
                        : verdict.gateStatus === "blocked_redflag"
                        ? "var(--danger)"
                        : "var(--text)",
                  }}
                >
                  {verdict.gateHeadline}
                </h1>
                <p className="text-xs sm:text-sm leading-relaxed" style={{ color: "var(--text-soft)" }}>
                  {verdict.gateDetail}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 pt-2 border-t text-center" style={{ borderColor: "var(--border)" }}>
              <div className="codex-panel py-2 px-1">
                <div className="text-[11px]" style={{ color: "var(--muted)" }}>完成度</div>
                <div className="text-base font-bold font-mono">{verdict.completionPct}%</div>
              </div>
              <div className="codex-panel py-2 px-1">
                <div className="text-[11px]" style={{ color: "var(--success)" }}>通過</div>
                <div className="text-base font-bold font-mono" style={{ color: "var(--success)" }}>{verdict.passCount}</div>
              </div>
              <div className="codex-panel py-2 px-1">
                <div className="text-[11px]" style={{ color: "var(--danger)" }}>紅旗</div>
                <div className="text-base font-bold font-mono" style={{ color: "var(--danger)" }}>{verdict.redflagCount}</div>
              </div>
              <div className="codex-panel py-2 px-1">
                <div className="text-[11px]" style={{ color: "var(--warn)" }}>未檢/待補</div>
                <div className="text-base font-bold font-mono" style={{ color: "var(--warn)" }}>
                  {verdict.pendingCount + verdict.retestCount}
                </div>
              </div>
            </div>
          </section>

          {/* 2. 綜合機率推論排行（嚴格依據已測實證，零數據不瞎猜！） */}
          <section className="codex-card p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-bold">
                綜合判定可能性機率分布
              </h2>
              <span className="codex-badge !text-[11px]">
                基於已完成 {verdict.completedSteps}/{verdict.totalSteps} 關 ＋ {caseData.instrumentSignals.length} 項實測證據
              </span>
            </div>

            {!verdict.hasAnyEvidence ? (
              <div
                className="p-5 border border-dashed text-center space-y-3"
                style={{ borderColor: "var(--border-strong)" }}
              >
                <div className="font-bold text-sm">尚無任何實測儀器數據</div>
                <p className="text-xs" style={{ color: "var(--muted)" }}>
                  為避免誤導鑑定師，系統在未取得任何實測結果前絕不亂給預設機率。請先完成第 1 關檢測或拍攝 FTIR／顯微照！
                </p>
                <button
                  type="button"
                  onClick={() => goToStep(0, -1)}
                  className="codex-btn-primary min-h-11 text-sm"
                >
                  立即開始第 1 關：{sop.steps[0].instrument} →
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {verdict.hypotheses.map((h, idx) => {
                  const barColor =
                    h.risk === "danger"
                      ? "var(--danger)"
                      : h.risk === "caution"
                      ? "var(--warn)"
                      : "var(--success)";
                  const badgeCls =
                    h.risk === "danger"
                      ? "codex-badge-danger"
                      : h.risk === "caution"
                      ? "codex-badge-warn"
                      : "codex-badge-success";
                  return (
                    <motion.div
                      key={h.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ ...QUEST_SPRING, delay: idx * 0.05 }}
                      className="p-3.5 border space-y-2"
                      style={{
                        background: idx === 0 ? "var(--surface-2)" : "var(--surface)",
                        borderColor: idx === 0 ? barColor : "var(--border)",
                        borderLeftWidth: idx === 0 ? "4px" : "1px",
                      }}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-sm sm:text-base">{h.label}</span>
                            {idx === 0 && (
                              <span className={`codex-badge ${badgeCls} !text-[11px]`}>
                                最可能傾向
                              </span>
                            )}
                          </div>
                          <div className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                            {h.subtitle}
                          </div>
                        </div>
                        <div
                          className="text-2xl font-bold font-mono shrink-0"
                          style={{ color: barColor }}
                        >
                          {h.probabilityPct}%
                        </div>
                      </div>

                      <div className="w-full h-2 overflow-hidden" style={{ background: "var(--surface-3)" }}>
                        <motion.div
                          className="h-full"
                          initial={{ width: 0 }}
                          animate={{ width: `${h.probabilityPct}%` }}
                          transition={{ ...PILL_SPRING, delay: 0.06 + idx * 0.05 }}
                          style={{ background: barColor }}
                        />
                      </div>

                      {h.supportingReasons.length > 0 && (
                        <div className="text-xs space-y-0.5 pt-0.5">
                          <span className="font-bold" style={{ color: "var(--text)" }}>
                            支持證據：
                          </span>
                          <span style={{ color: "var(--text-soft)" }}>
                            {h.supportingReasons.join("；")}
                          </span>
                        </div>
                      )}
                      {h.contradictingReasons.length > 0 && (
                        <div className="text-xs space-y-0.5">
                          <span className="font-bold" style={{ color: "var(--muted)" }}>
                            削弱／排除理由：
                          </span>
                          <span style={{ color: "var(--muted)" }}>
                            {h.contradictingReasons.join("；")}
                          </span>
                        </div>
                      )}
                    </motion.div>
                  );
                })}

                {verdict.originHints.length > 0 && (
                  <div
                    className="p-3.5 border space-y-1 text-xs sm:text-sm"
                    style={{ background: "var(--info-bg)", borderColor: "var(--info-border)" }}
                  >
                    <div className="font-bold" style={{ color: "var(--info)" }}>
                      產地傾向線索彙整
                    </div>
                    <ul className="list-disc pl-5 space-y-1" style={{ color: "var(--text)" }}>
                      {verdict.originHints.map((o, i) => (
                        <li key={i}>{o}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 3. 接下來還需要做什麼檢測？（具體補測清單＋一鍵跳關） */}
          <section className="codex-card p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-bold">
                還需要做什麼檢測？
              </h2>
              <span className="text-xs font-mono" style={{ color: "var(--muted)" }}>
                {verdict.recommendedTests.length} 項提醒
              </span>
            </div>

            {verdict.recommendedTests.length === 0 ? (
              <div
                className="p-4 border text-sm font-semibold flex items-center gap-2"
                style={{
                  background: "var(--success-bg)",
                  borderColor: "var(--success-border)",
                  color: "var(--success)",
                }}
              >
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>本 SOP 所有必檢關卡均已完成且無高危遺漏項目！</span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {verdict.recommendedTests.map((t, idx) => {
                  const isCrit = t.priority === "critical";
                  const isAdv = t.priority === "advanced";
                  const targetIdx = t.stepId
                    ? sop.steps.findIndex((s) => s.id === t.stepId)
                    : -1;
                  return (
                    <div
                      key={`${t.instrument}-${idx}`}
                      className="p-3.5 border space-y-2"
                      style={{
                        background: isCrit
                          ? "var(--danger-bg)"
                          : isAdv
                          ? "var(--warn-bg)"
                          : "var(--surface-2)",
                        borderColor: isCrit
                          ? "var(--danger-border)"
                          : isAdv
                          ? "var(--warn-border)"
                          : "var(--border-strong)",
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`codex-badge !text-[11px] ${
                                isCrit
                                  ? "codex-badge-danger"
                                  : isAdv
                                  ? "codex-badge-warn"
                                  : ""
                              }`}
                            >
                              {isCrit ? "高危必補" : isAdv ? "進階外送建議" : "必檢未完成"}
                            </span>
                            <span className="font-bold text-sm">{t.instrument}</span>
                          </div>
                          <div className="text-xs sm:text-sm font-semibold mt-1">{t.reason}</div>
                        </div>
                        {targetIdx >= 0 && (
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.95 }}
                            onClick={() => goToStep(targetIdx, -1)}
                            className="codex-btn-primary !py-1.5 !px-3 text-xs shrink-0 print:hidden"
                          >
                            去測這關 →
                          </motion.button>
                        )}
                      </div>
                      <p className="text-xs leading-relaxed" style={{ color: "var(--text-soft)" }}>
                        {t.actionHint}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3-B. 分店替代設備輔助總覽（吉林／台中店顯示本店可用方法與送延吉店時機） */}
          {branchId !== "yanji" && plan.canUseGuidance.length > 0 && (
            <section
              className="codex-card p-4 sm:p-5 space-y-2.5 text-xs sm:text-sm"
              style={{ borderLeftWidth: "4px", borderLeftColor: "var(--info)" }}
            >
              <div className="font-bold" style={{ color: "var(--info)" }}>
                {branch.shortName}現有儀器替代摘要（已自動隱藏：{plan.hiddenInstruments.join("、")}）
              </div>
              <ul className="list-disc pl-5 space-y-1 leading-relaxed" style={{ color: "var(--text-soft)" }}>
                {plan.canUseGuidance.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
              {plan.transferToYanjiTriggers.length > 0 && (
                <div
                  className="p-3 border space-y-1 text-xs"
                  style={{ background: "var(--warn-bg)", borderColor: "var(--warn-border)" }}
                >
                  <div className="font-bold" style={{ color: "var(--warn)" }}>
                    調件送【延吉店】複檢標準：
                  </div>
                  {plan.transferToYanjiTriggers.map((tr, i) => (
                    <p key={i} className="leading-relaxed">{tr}</p>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 4. 逐關紀錄總覽與匯出列印 */}
          <section className="codex-card p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-bold">案件資訊與留底輸出</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={caseData.caseNo}
                onChange={(e) => updateCase((prev) => ({ ...prev, caseNo: e.target.value }))}
                placeholder="填寫合約／單號（如 01A2612005）"
                className="codex-input text-sm font-mono"
              />
              <input
                type="text"
                value={caseData.appraiser}
                onChange={(e) => updateCase((prev) => ({ ...prev, appraiser: e.target.value }))}
                placeholder="填寫鑑定師姓名"
                className="codex-input text-sm"
              />
            </div>

            <div className="divide-y border text-xs" style={{ borderColor: "var(--border)" }}>
              {sop.steps.map((st, idx) => {
                const d = caseData.stepDecisions[st.id] || "pending";
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => goToStep(idx, -1)}
                    className="w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 hover:opacity-85 cursor-pointer"
                    style={{ background: "var(--surface)" }}
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-bold mr-1.5">STEP {st.order}</span>
                      <span className="font-bold">{st.instrument}</span>
                      {caseData.stepNotes[st.id] && (
                        <div className="truncate mt-0.5" style={{ color: "var(--muted)" }}>
                          {caseData.stepNotes[st.id]}
                        </div>
                      )}
                    </div>
                    <span
                      className={`codex-badge !text-[11px] shrink-0 ${
                        d === "pass"
                          ? "codex-badge-success"
                          : d === "redflag"
                          ? "codex-badge-danger"
                          : d === "need_retest"
                          ? "codex-badge-warn"
                          : ""
                      }`}
                    >
                      {d === "pass" ? "通過" : d === "redflag" ? "紅旗" : d === "need_retest" ? "待補測" : "未檢"}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 print:hidden">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={copyFinalReport}
                className="codex-btn-primary min-h-11 text-sm"
              >
                <Copy className="w-4 h-4" />
                <span>{copied ? "已複製報告！" : "複製機率與報告"}</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => window.print()}
                className="codex-btn-outline min-h-11 text-sm"
              >
                <Printer className="w-4 h-4" />
                <span>列印／存 PDF</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={resetAll}
                className="codex-btn-outline min-h-11 text-sm"
              >
                <RotateCcw className="w-4 h-4" />
                <span>鑑定下一顆寶石</span>
              </motion.button>
            </div>
          </section>
        </motion.div>
      )}
      </AnimatePresence>

      {/* 手機底部固定單手導覽條（緊貼精巧底部導覽上方、不超寬零晃動） */}
      <AnimatePresence>
        {stage === "step" && currentStep && (
          <motion.div
            key="sticky-step-footer"
            initial={{ y: 28, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 28, opacity: 0 }}
            transition={QUEST_SPRING}
            className="fixed bottom-[calc(2.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-0 inset-x-0 z-30 w-full max-w-[100vw] overflow-hidden border-t px-2.5 sm:px-3 py-2 print:hidden"
            style={{ background: "var(--surface)", borderColor: "var(--border-strong)" }}
          >
            <div className="max-w-3xl mx-auto flex items-center gap-2 min-w-0">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => (stepIdx === 0 ? goToStart() : goToStep(stepIdx - 1, -1))}
                className="codex-btn-outline min-h-10 sm:min-h-11 px-3 text-xs sm:text-sm shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>{stepIdx === 0 ? "起點" : "上一關"}</span>
              </motion.button>

              {stepIdx < sop.steps.length - 1 ? (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => goToStep(stepIdx + 1, 1)}
                  className="codex-btn-primary flex-1 min-w-0 min-h-10 sm:min-h-11 px-3 text-xs sm:text-sm"
                >
                  <span className="truncate">
                    {currentStepState === "pending"
                      ? `先跳過 → 第 ${stepIdx + 2} 關：${sop.steps[stepIdx + 1].instrument}`
                      : `下一關：${sop.steps[stepIdx + 1].instrument}`}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                </motion.button>
              ) : (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={goToVerdict}
                  className="codex-btn-primary flex-1 min-w-0 min-h-10 sm:min-h-11 px-3 text-xs sm:text-sm"
                >
                  <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span className="truncate">查看綜合機率與補測建議</span>
                  <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                </motion.button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 實拍放大燈箱（平滑淡入＋微彈出） */}
      <AnimatePresence>
        {lightboxSrc && (
          <motion.div
            key="lightbox-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3"
            onClick={() => setLightboxSrc(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={QUEST_SPRING}
              className="codex-card max-w-3xl w-full p-3.5 space-y-2.5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-sm">{lightboxSrc.title}</div>
                <button
                  type="button"
                  onClick={() => setLightboxSrc(null)}
                  className="codex-btn-outline !py-1 !px-2 text-xs"
                >
                  <X className="w-4 h-4" /> 關閉
                </button>
              </div>
              <div className="bg-black max-h-[75vh] overflow-auto flex items-center justify-center">
                <img src={lightboxSrc.src} alt={lightboxSrc.title} className="max-w-full max-h-[75vh] object-contain" />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
