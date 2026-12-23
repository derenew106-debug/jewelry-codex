import type { AntiOversightSop, BranchId, GemCategoryId } from "@/types/codex";
import { ANTI_OVERSIGHT_SOPS } from "@/data/sops";
import { BRANCH_PROFILES, buildBranchAwareSop } from "@/lib/branch-profiles";
import type { ActiveInspectionCase, StepDecision } from "@/lib/case-session";
import { createEmptyCase, gemCategoryToSopId } from "@/lib/case-session";
import { INSTRUMENT_EVIDENCE_ITEMS, SOP_STEP_QUICK_SIGNALS } from "@/lib/inclusion-analyzer";
import type { SpectrumMatchResult } from "@/lib/spectrum-matcher";

export type HypothesisRisk = "safe" | "caution" | "danger";

export interface VerdictHypothesis {
  id: string;
  label: string;
  subtitle: string;
  probabilityPct: number;
  risk: HypothesisRisk;
  supportingReasons: string[];
  contradictingReasons: string[];
}

export interface RecommendedNextTest {
  stepId?: string;
  stepOrder?: number;
  instrument: string;
  priority: "critical" | "required" | "advanced";
  reason: string;
  actionHint: string;
}

export interface QuestVerdictReport {
  hasAnyEvidence: boolean;
  completionPct: number;
  completedSteps: number;
  totalSteps: number;
  passCount: number;
  redflagCount: number;
  retestCount: number;
  pendingCount: number;
  gateStatus: "cleared" | "blocked_redflag" | "incomplete";
  gateHeadline: string;
  gateDetail: string;
  hypotheses: VerdictHypothesis[];
  recommendedTests: RecommendedNextTest[];
  originHints: string[];
}

export interface UnknownGemCandidate {
  gemCategory: GemCategoryId;
  gemName: string;
  probabilityPct: number;
  bestMatch: SpectrumMatchResult;
  recommendedSopId: string | null;
  natureSummary: string;
  nextStepHint: string;
}

/**
 * 將未知寶石的 FTIR 全庫比對結果按「寶石品項」聚類，計算各品項相對可能性與建議進入的破關 SOP
 */
export function rankUnknownGemFromFtir(matches: SpectrumMatchResult[]): UnknownGemCandidate[] {
  if (!matches.length) return [];

  const byGem = new Map<GemCategoryId, SpectrumMatchResult[]>();
  for (const m of matches) {
    const list = byGem.get(m.entry.gemCategory) || [];
    list.push(m);
    byGem.set(m.entry.gemCategory, list);
  }

  const rawEntries: Array<{
    gemCategory: GemCategoryId;
    bestMatch: SpectrumMatchResult;
    rawScore: number;
  }> = [];

  for (const [gemCategory, list] of byGem.entries()) {
    const sorted = [...list].sort((a, b) => b.similarityPct - a.similarityPct);
    const best = sorted[0];
    // 使用高溫指數縮放拉開高吻合度與雜訊的差距
    const rawScore = Math.exp((best.similarityPct - 50) / 11);
    rawEntries.push({ gemCategory, bestMatch: best, rawScore });
  }

  rawEntries.sort((a, b) => b.rawScore - a.rawScore);
  const top = rawEntries.slice(0, 4);
  const sumScore = top.reduce((acc, x) => acc + x.rawScore, 0) || 1;

  // 正規化為加總 100%
  let remain = 100;
  return top.map((item, idx) => {
    const pct =
      idx === top.length - 1
        ? Math.max(1, remain)
        : Math.max(1, Math.round((item.rawScore / sumScore) * 100));
    remain -= pct;

    const entry = item.bestMatch.entry;
    const sopId = gemCategoryToSopId(item.gemCategory, entry.code);
    const nextStepHint =
      entry.gemCategory === "diamond"
        ? "建議立即進入鑽石防漏破關，續測 GLIS 螢光/磷光與 532/785nm PL 排除 HPHT 改色與 CVD 合成。"
        : entry.gemCategory === "ruby" || entry.gemCategory === "sapphire"
        ? "建議進入剛玉防漏破關，續測 EDXRF（Pb/Fe/Ga）、GLIS 與顯微包裹體確認無燒／有燒／鉛玻璃。"
        : entry.gemCategory === "emerald"
        ? "建議進入祖母綠防漏破關，以 785nm 拉曼直打裂隙驗證 1608 環氧樹脂，再測 GLIS 與 UV-Vis 810nm 產地。"
        : entry.gemCategory === "jadeite"
        ? "建議進入翡翠防漏破關，續測 532/785 拉曼確認硬玉 699、UV-Vis 查 C 貨染色與顯微查酸蝕網紋。"
        : entry.gemCategory === "spinel"
        ? "建議進入尖晶石防漏破關，必測 532nm 拉曼 405 cm⁻¹ FWHM 確認有無熱處理或合成。"
        : entry.gemCategory === "tourmaline"
        ? "建議進入帕拉伊巴破關，必測 EDXRF 驗證是否含 Cu 銅＋Mn 錳，攔截磷灰石仿品。"
        : entry.gemCategory === "alexandrite"
        ? "建議進入亞歷山大石破關，以拉曼 935 cm⁻¹ 排除變色剛玉，並用 EDXRF 排除合成觸媒。"
        : entry.gemCategory === "pearl" || entry.gemCategory === "organic_jade"
        ? "建議進入珍珠／有機破關，續測 EDXRF（Mn/Sr/Ag）與 UV-Vis 漫反射確認海水/淡水與染色。"
        : "建議續以 532/785nm 拉曼確認主體礦物峰，再拍顯微包裹體進行六大實驗室比對。";

    return {
      gemCategory: item.gemCategory,
      gemName: entry.gemName,
      probabilityPct: pct,
      bestMatch: item.bestMatch,
      recommendedSopId: sopId,
      natureSummary: `${entry.code} · ${entry.treatmentLabel}`,
      nextStepHint,
    };
  });
}

interface HypothesisTemplate {
  id: string;
  label: string;
  subtitle: string;
  risk: HypothesisRisk;
  basePrior: number;
}

function getTemplatesForSop(sopId: string): HypothesisTemplate[] {
  switch (sopId) {
    case "sop-diamond-colorless":
      return [
        { id: "nat_untr", label: "天然未改色鑽石", subtitle: "無 HPHT 改色、無合成、無淨度充填", risk: "safe", basePrior: 0.5 },
        { id: "hpht_tr", label: "天然鑽石經 HPHT 改色處理", subtitle: "常見於 Type IIa 褐鑽高溫高壓去色", risk: "danger", basePrior: -0.5 },
        { id: "syn_cvd", label: "實驗室 CVD 合成鑽石", subtitle: "需嚴查 3123 cm⁻¹、737nm SiV⁻ 與層狀條紋", risk: "danger", basePrior: -0.7 },
        { id: "syn_hpht", label: "實驗室 HPHT 合成鑽石", subtitle: "需嚴查立方八面體十字分區、長磷光與 Ni 883/884", risk: "danger", basePrior: -0.8 },
        { id: "clarity_or_sim", label: "淨度充填／雷射鑽孔或仿品", subtitle: "高鉛玻璃閃光、莫桑石或 CZ", risk: "danger", basePrior: -1.1 },
      ];
    case "sop-diamond-fancy":
      return [
        { id: "nat_untr", label: "天然原色彩鑽（未改色）", subtitle: "致色機制符合天然 Cape / 550nm 塑性變形 / 天然 IIb", risk: "safe", basePrior: 0.3 },
        { id: "irrad_tr", label: "人工輻照／退火改色彩鑽", subtitle: "H1b/H1c/H1a、594nm 退火線或 575/637 主導", risk: "danger", basePrior: -0.3 },
        { id: "hpht_tr", label: "HPHT 高溫高壓改色彩鑽", subtitle: "Ia 褐轉黃或異常 H2/H3 反應", risk: "danger", basePrior: -0.5 },
        { id: "syn_dia", label: "實驗室合成彩鑽（CVD / HPHT）", subtitle: "十字幾何分區、層狀生長紋或合成 PL 峰", risk: "danger", basePrior: -0.6 },
      ];
    case "sop-ruby":
      return [
        { id: "nat_unheated", label: "天然無燒紅寶石（Unheated）", subtitle: "礦物峰與絲狀完整，未見熱蝕與充填", risk: "safe", basePrior: 0.3 },
        { id: "nat_heated", label: "天然有燒紅寶石（傳統／低溫燒）", subtitle: "3309 系列峰、點狀絲或雪球爆裂暈圈", risk: "caution", basePrior: 0.05 },
        { id: "lead_glass", label: "鉛玻璃充填／助熔劑癒合紅寶石", subtitle: "Pb/Bi 檢出、FTIR 鉛玻璃寬帶或藍橘閃光氣泡", risk: "danger", basePrior: -0.7 },
        { id: "syn_ruby", label: "實驗室合成紅寶石（火焰／水熱／助熔劑）", subtitle: "極低 Ga、弧形色帶、水熱尖峰或觸媒殘留", risk: "danger", basePrior: -0.8 },
      ];
    case "sop-sapphire":
      return [
        { id: "nat_unheated", label: "天然無燒藍寶石（Unheated）", subtitle: "無白堊螢光、3161/礦物峰完整、絲狀銳利", risk: "safe", basePrior: 0.3 },
        { id: "nat_heated", label: "天然傳統熱處理藍寶石（Heated）", subtitle: "GLIS 白堊藍白螢光、3309 系列或熱蝕暈圈", risk: "caution", basePrior: 0.1 },
        { id: "hpht_be", label: "HPHT 高壓燒／鈹(Be)或鈦擴散處理", subtitle: "FTIR 2627/3220、浸液擴散色圈或表層濃色網", risk: "danger", basePrior: -0.7 },
        { id: "syn_sapphire", label: "實驗室合成藍寶石", subtitle: "極低 Ga、弧形生長紋或合成助熔劑殘留", risk: "danger", basePrior: -0.9 },
      ];
    case "sop-emerald":
      return [
        { id: "nat_no_oil", label: "天然無油／極微油祖母綠", subtitle: "具 5270/3694 通道水，3100–2800 潔淨無充填", risk: "safe", basePrior: 0.15 },
        { id: "nat_oil", label: "天然傳統雪松油優化祖母綠", subtitle: "見 2960/2927/2872 油谷，無 3055/1608 環氧峰", risk: "caution", basePrior: 0.1 },
        { id: "nat_resin", label: "天然人工環氧樹脂／聚合物充填", subtitle: "3055/1735/1608 峰、785nm 1608 或 GLIS 強藍白螢光網", risk: "danger", basePrior: -0.35 },
        { id: "syn_emerald", label: "實驗室合成祖母綠（水熱／助熔劑）", subtitle: "缺通道水或見 2990/2815 氯峰、人字紋、Mo/Pt 觸媒", risk: "danger", basePrior: -0.8 },
      ];
    case "sop-jadeite":
      return [
        { id: "jad_a", label: "天然翡翠 A 貨（無酸洗注膠、無染色）", subtitle: "硬玉 699、無 3055/4060 膠峰、無 630-670 染帶", risk: "safe", basePrior: 0.3 },
        { id: "jad_b", label: "翡翠 B 貨（酸洗注膠處理）", subtitle: "FTIR 3055/1730/4060 環氧峰、GLIS 網狀螢光、酸蝕網紋", risk: "danger", basePrior: -0.45 },
        { id: "jad_c", label: "翡翠 C 貨／B+C 貨（人工染色）", subtitle: "UV-Vis 630-670 寬染帶、裂隙絲網染料", risk: "danger", basePrior: -0.6 },
        { id: "jad_sim", label: "非翡翠仿品（石英岩／水沫子／軟玉／玻璃）", subtitle: "拉曼非硬玉 699 cm⁻¹", risk: "danger", basePrior: -0.9 },
      ];
    case "sop-spinel":
      return [
        { id: "nat_unheated", label: "天然未加熱尖晶石", subtitle: "405 cm⁻¹ FWHM 尖銳、無注膠、具天然 Zn/Ga", risk: "safe", basePrior: 0.35 },
        { id: "nat_treated", label: "天然熱處理或裂隙充填尖晶石", subtitle: "405 FWHM 展寬 (>11 cm⁻¹) 或檢出裂隙油膠", risk: "danger", basePrior: -0.4 },
        { id: "syn_spinel", label: "實驗室合成尖晶石（火焰／助熔劑）", subtitle: "缺 Zn/Ga、蛇紋消光、Pb/Mo 殘留或 415 寬肩", risk: "danger", basePrior: -0.7 },
      ];
    case "sop-paraiba":
      return [
        { id: "nat_paraiba", label: "天然含銅帕拉伊巴碧璽", subtitle: "FTIR BO₃＋EDXRF Cu+Mn＋UV-Vis 700/900nm 雙帶全過", risk: "safe", basePrior: 0.2 },
        { id: "non_cu_or_resin", label: "一般藍碧璽（無 Cu）或注膠處理碧璽", subtitle: "不含銅不可稱帕拉伊巴，或裂隙含 1608/1735 樹脂", risk: "danger", basePrior: -0.3 },
        { id: "sim_apatite", label: "磷灰石／海藍寶等仿品", subtitle: "PO₄³⁻ 1095/1040、高 Ca+P 或拉曼 963 cm⁻¹", risk: "danger", basePrior: -0.7 },
      ];
    case "sop-alexandrite":
      return [
        { id: "nat_alx", label: "天然亞歷山大變色石", subtitle: "拉曼 935＋FTIR 4150/2403/2163 氫三峰＋天然 Ga/Sn", risk: "safe", basePrior: 0.25 },
        { id: "syn_alx", label: "實驗室合成亞歷山大石（提拉／助熔劑）", subtitle: "缺結構氫三峰、弧形紋或檢出 Mo/Pt/Pb", risk: "danger", basePrior: -0.45 },
        { id: "sim_alx", label: "變色剛玉／石榴石／尖晶石仿品", subtitle: "拉曼非 935 cm⁻¹（見 417 / 405 / 880）", risk: "danger", basePrior: -0.75 },
      ];
    case "sop-pearl":
    default:
      return [
        { id: "nat_pearl", label: "天然未處理海水珠／天然有機寶石", subtitle: "無 1730 覆膜、高 Sr 低 Mn、天然色素譜吻合", risk: "safe", basePrior: 0.3 },
        { id: "treated_or_fresh", label: "染色／覆膜／淡水冒充海水珠", subtitle: "高 Mn、檢出 Ag 銀、缺 700nm 谷或 1730 塗層峰", risk: "danger", basePrior: -0.4 },
        { id: "sim_or_illegal", label: "塑膠仿珠／假琥珀／受管制現代象牙", subtitle: "覆膜仿品、柯巴脂或史氏紋 >115°", risk: "danger", basePrior: -0.8 },
      ];
  }
}

/**
 * 依據實測儀器證據、各關卡判定與顯微包裹體採納結果，計算綜合機率與尚須補測項目。
 * 原則：零數據時不給假機率；有紅旗絕不放行；未測關鍵關卡絕不假裝 99% 安全！
 */
export function computeQuestVerdict(
  sop: AntiOversightSop,
  caseData: ActiveInspectionCase,
  branchId: BranchId = "yanji"
): QuestVerdictReport {
  const signalMap = new Map(INSTRUMENT_EVIDENCE_ITEMS.map((i) => [i.id, i]));
  const signals = new Set(caseData.instrumentSignals);

  let passCount = 0;
  let redflagCount = 0;
  let retestCount = 0;
  let pendingCount = 0;

  for (const st of sop.steps) {
    const d = caseData.stepDecisions[st.id] || "pending";
    if (d === "pass") passCount++;
    else if (d === "redflag") redflagCount++;
    else if (d === "need_retest") retestCount++;
    else pendingCount++;
  }

  const totalSteps = sop.steps.length;
  const completedSteps = passCount + redflagCount + retestCount;
  const completionPct = Math.round((completedSteps / Math.max(1, totalSteps)) * 100);
  const hasAnyEvidence =
    completedSteps > 0 ||
    signals.size > 0 ||
    Object.keys(caseData.stepFtirMatch).length > 0 ||
    Boolean(caseData.adoptedInclusionSummary);

  const templates = getTemplatesForSop(sop.id);
  const scores = new Map<string, number>();
  const pros = new Map<string, string[]>();
  const cons = new Map<string, string[]>();
  for (const t of templates) {
    scores.set(t.id, t.basePrior);
    pros.set(t.id, []);
    cons.set(t.id, []);
  }

  const add = (hypId: string, delta: number, reason?: string) => {
    if (!scores.has(hypId)) return;
    scores.set(hypId, (scores.get(hypId) || 0) + delta);
    if (reason) {
      if (delta > 0) pros.get(hypId)?.push(reason);
      else cons.get(hypId)?.push(reason);
    }
  };

  const originHints: string[] = [];

  // 1. 依各關卡決策提供基礎加權（但不壓過關鍵儀器鐵證）
  for (const st of sop.steps) {
    const d = caseData.stepDecisions[st.id] || "pending";
    const safeHyp = templates[0]?.id;
    if (d === "pass" && safeHyp) {
      add(safeHyp, 0.55, `STEP ${st.order}（${st.instrument}）檢測通過`);
    } else if (d === "redflag" && safeHyp) {
      add(safeHyp, -1.4, `STEP ${st.order}（${st.instrument}）標記為紅旗異常`);
      // 若沒有對應更細緻的 signal，略提高所有異常假說權重
      const stepQ = SOP_STEP_QUICK_SIGNALS[st.id] || [];
      const hasSpecificSignal = stepQ.some((sid) => signals.has(sid));
      if (!hasSpecificSignal) {
        for (const t of templates.slice(1)) add(t.id, 0.85, `STEP ${st.order} 檢出異常`);
      }
    } else if (d === "need_retest" && safeHyp) {
      add(safeHyp, -0.35, `STEP ${st.order}（${st.instrument}）標記待補測`);
    }
  }

  // 2. 精密儀器具體實測證據權重（嚴格遵循 GIA/SSEF/Lotus/GRS 決策樹）
  const has = (id: string) => signals.has(id);
  const lbl = (id: string) => signalMap.get(id)?.label || id;

  // --- 鑽石 ---
  if (sop.id === "sop-diamond-colorless" || sop.id === "sop-diamond-fancy") {
    if (has("ftir_dia_ia")) {
      add("nat_untr", 1.8, lbl("ftir_dia_ia"));
      add("syn_cvd", -2.2, "Type IaAB 排除 CVD 合成");
      add("syn_hpht", -2.0, "Type IaAB 排除典型 HPHT 合成");
    }
    if (has("ftir_dia_iia")) {
      add("nat_untr", -0.6, "Type IIa 屬高危群，需靠 GLIS/PL 才能放行");
      add("hpht_tr", 1.6, lbl("ftir_dia_iia"));
      add("syn_cvd", 1.35, "Type IIa 涵蓋 CVD 合成高風險群");
      add("syn_hpht", 1.0, "Type IIa 涵蓋 HPHT 合成風險群");
    }
    if (has("ftir_dia_3123")) {
      add("syn_cvd", 4.2, lbl("ftir_dia_3123"));
      add("nat_untr", -3.8, "3123 cm⁻¹ 強烈否決天然未處理");
    }
    if (has("ftir_dia_irrad") || has("uvvis_dia_irrad")) {
      add("irrad_tr", 3.6, has("ftir_dia_irrad") ? lbl("ftir_dia_irrad") : lbl("uvvis_dia_irrad"));
      add("nat_untr", -3.2, "檢出人工輻照退火特徵");
    }
    if (has("glis_hpht_cross")) {
      add("syn_hpht", 4.5, lbl("glis_hpht_cross"));
      add("syn_dia", 4.0, lbl("glis_hpht_cross"));
      add("nat_untr", -4.0, "十字幾何分區否決天然鑽石");
    }
    if (has("glis_cvd_layer")) {
      add("syn_cvd", 4.0, lbl("glis_cvd_layer"));
      add("syn_dia", 3.8, lbl("glis_cvd_layer"));
      add("nat_untr", -3.5, "平行層紋／NV 螢光否決天然未處理");
    }
    if (has("raman_dia_737_hpht") || has("pl_dia_cvd_737")) {
      const r = has("pl_dia_cvd_737") ? lbl("pl_dia_cvd_737") : lbl("raman_dia_737_hpht");
      add("syn_cvd", 4.3, r);
      add("syn_dia", 4.0, r);
      add("nat_untr", -4.0, "PL 檢出 737 nm SiV⁻ 矽空位異常峰");
    }
    if (has("pl_dia_hpht_treated")) {
      add("hpht_tr", 4.2, lbl("pl_dia_hpht_treated"));
      add("nat_untr", -3.8, "PL 見 637 nm NV⁻ ≫ 575 nm NV⁰ ＋ H3 503.2");
    }
    if (has("pl_dia_hpht_syn_ni")) {
      add("syn_hpht", 4.6, lbl("pl_dia_hpht_syn_ni"));
      add("syn_dia", 4.2, lbl("pl_dia_hpht_syn_ni"));
      add("nat_untr", -4.2, "PL 檢出 Ni 882.9/884.6 nm 金屬催化劑雙線");
    }
    if (has("pl_dia_irrad_gr1")) {
      add("irrad_tr", 4.2, lbl("pl_dia_irrad_gr1"));
      add("nat_untr", -3.8, "PL 檢出 741 GR1 ＋ 594 退火特徵");
    }
    if (has("pl_dia_natural_ok")) {
      add("nat_untr", 1.8, lbl("pl_dia_natural_ok"));
      add("syn_cvd", -2.2, "PL 無 737 SiV⁻ / 596/597");
      add("syn_hpht", -2.0, "PL 無 883/884 Ni");
      add("hpht_tr", -1.6, "PL 無異常 637 ≫ 575 NV 尖峰");
    }
    if (has("id100_pass")) {
      add("nat_untr", 1.5, lbl("id100_pass"));
      add("syn_cvd", -1.6, "ID100 通過天然 Type Ia 篩檢");
      add("syn_hpht", -1.6, "ID100 通過天然 Type Ia 篩檢");
    }
    if (has("id100_refer")) {
      add("nat_untr", -1.4, "ID100 亮 REFER 轉介，門市禁放行");
      add("syn_cvd", 1.9, lbl("id100_refer"));
      add("syn_hpht", 1.7, lbl("id100_refer"));
      add("hpht_tr", 1.8, "ID100 Refer 涵蓋 Type IIa HPHT 改色高危群");
      add("syn_dia", 2.0, lbl("id100_refer"));
    }
    if (has("uv_syn_phosphor")) {
      add("syn_hpht", 3.0, lbl("uv_syn_phosphor"));
      add("syn_cvd", 2.6, lbl("uv_syn_phosphor"));
      add("syn_dia", 2.8, lbl("uv_syn_phosphor"));
      add("nat_untr", -2.8, "UV 燈見持續磷光或異常強橘紅螢光");
    }
    if (has("uv_natural_ok")) {
      add("nat_untr", 0.7, lbl("uv_natural_ok"));
    }
    if (has("edxrf_pb")) {
      add("clarity_or_sim", 4.0, lbl("edxrf_pb"));
      add("nat_untr", -3.0, "檢出鉛玻璃充填元素");
    }
    if (has("glis_natural_ok")) {
      add("nat_untr", 1.3, lbl("glis_natural_ok"));
      add("syn_hpht", -1.6, "GLIS 無合成十字分區與長磷光");
      add("syn_cvd", -1.4, "GLIS 無 CVD 層紋");
    }
    if (has("raman_natural_ok")) {
      add("nat_untr", 1.2, lbl("raman_natural_ok"));
      add("clarity_or_sim", -1.8, "拉曼確認鑽石本體");
    }
  }

  // --- 紅寶石 / 藍寶石 ---
  if (sop.id === "sop-ruby" || sop.id === "sop-sapphire") {
    if (has("ftir_cor_unheated")) {
      add("nat_unheated", 2.2, lbl("ftir_cor_unheated"));
      add("nat_heated", -1.2, "具天然未高溫燒礦物峰");
      add("syn_ruby", -2.0);
      add("syn_sapphire", -2.0);
    }
    if (has("ftir_cor_3309")) {
      add("nat_heated", 2.8, lbl("ftir_cor_3309"));
      add("nat_unheated", -2.2, "3309+3232 複峰指向加熱處理");
    }
    if (has("ftir_cor_hpht")) {
      add("hpht_be", 4.0, lbl("ftir_cor_hpht"));
      add("nat_heated", 1.5, lbl("ftir_cor_hpht"));
      add("nat_unheated", -3.5, "2627/3220 強烈否決無燒");
    }
    if (has("ftir_leadglass") || has("edxrf_pb")) {
      const reason = has("ftir_leadglass") ? lbl("ftir_leadglass") : lbl("edxrf_pb");
      add("lead_glass", 4.5, reason);
      add("nat_unheated", -4.0, "檢出高鉛玻璃充填證據");
      add("nat_heated", -1.2);
    }
    if (has("ftir_flat_dry")) {
      add("nat_heated", 1.1, lbl("ftir_flat_dry"));
      add("hpht_be", 1.2, "全平坦無水峰需防高溫燒／Be 擴散");
      add("syn_ruby", 1.0);
      add("syn_sapphire", 1.0);
      add("nat_unheated", -0.8);
    }
    if (has("glis_chalky") || has("uv_chalky_heat")) {
      const r = has("glis_chalky") ? lbl("glis_chalky") : lbl("uv_chalky_heat");
      add("nat_heated", 3.2, r);
      add("hpht_be", 1.4, "白堊藍白螢光代表高溫熱處理");
      add("nat_unheated", -3.0, "白堊藍白螢光否決無燒");
    }
    if (has("uv_resin_glow")) {
      add("lead_glass", 2.2, lbl("uv_resin_glow"));
      add("nat_unheated", -1.8);
    }
    if (has("uv_ruby_syn_bright")) {
      add("syn_ruby", 1.8, lbl("uv_ruby_syn_bright"));
      add("nat_unheated", -0.8);
    }
    if (has("ccf_red_alert")) {
      add("syn_sapphire", 2.8, lbl("ccf_red_alert"));
      add("nat_unheated", -2.2, "藍寶於 CCF 呈刺眼鮮紅，須嚴防鈷藍合成尖晶／玻璃");
    }
    if (has("pl_ruby_natural_rline")) {
      add("nat_unheated", 0.6, lbl("pl_ruby_natural_rline"));
    }
    if (has("pl_spinel_heated_syn") && sop.id === "sop-ruby") {
      add("syn_ruby", 2.4, "PL 主峰落於 685–688 nm（非 694 剛玉，實為尖晶石仿冒！）");
      add("nat_unheated", -3.2);
    }
    if (has("edxrf_low_ga_syn") || has("edxrf_syn_metal")) {
      const r = has("edxrf_low_ga_syn") ? lbl("edxrf_low_ga_syn") : lbl("edxrf_syn_metal");
      add("syn_ruby", 4.2, r);
      add("syn_sapphire", 4.2, r);
      add("nat_unheated", -3.5, "EDXRF 微量元素異常指向合成");
    }
    if (has("ftir_resin_oil") || has("raman_resin_1608")) {
      add("lead_glass", 2.0, "裂隙檢出樹脂／油膠充填");
      add("nat_unheated", -1.8);
    }
    if (has("edxrf_low_fe_high_v")) {
      add("nat_unheated", 0.5);
      originHints.push("EDXRF 低 Fe 高 V/Cr：傾向變質大理岩型產地（如緬甸抹谷、喀什米爾、斯里蘭卡）");
    }
    if (has("edxrf_high_fe")) {
      originHints.push("EDXRF 中高 Fe：傾向莫三比克（紅寶）或玄武岩岩漿型（藍寶，如澳洲／泰國／馬達加斯加）");
    }
    if (has("uvvis_sp_880")) {
      originHints.push("UV-Vis 強 880 nm 吸收帶：指向玄武岩型產地（排除喀什米爾／斯里蘭卡變質型）");
    }
  }

  // --- 祖母綠 ---
  if (sop.id === "sop-emerald") {
    if (has("ftir_em_natural_water")) {
      add("nat_no_oil", 2.4, lbl("ftir_em_natural_water"));
      add("syn_emerald", -2.2, "天然通道水排除助熔劑合成");
    }
    if (has("ftir_em_cedar_oil")) {
      add("nat_oil", 3.2, lbl("ftir_em_cedar_oil"));
      add("nat_no_oil", -2.5, "檢出雪松油吸收谷");
    }
    if (has("ftir_resin_oil") || has("raman_resin_1608") || has("glis_resin_glow") || has("uv_resin_glow")) {
      const r = has("raman_resin_1608")
        ? lbl("raman_resin_1608")
        : has("ftir_resin_oil")
        ? lbl("ftir_resin_oil")
        : has("glis_resin_glow")
        ? lbl("glis_resin_glow")
        : lbl("uv_resin_glow");
      add("nat_resin", 4.0, r);
      add("nat_no_oil", -3.8, "檢出人工環氧樹脂充填");
      add("nat_oil", -1.6);
    }
    if (has("uv_ruby_syn_bright")) {
      add("syn_emerald", 2.0, lbl("uv_ruby_syn_bright"));
      add("nat_no_oil", -1.0);
    }
    if (has("pl_emerald_cr")) {
      add("nat_no_oil", 0.4, lbl("pl_emerald_cr"));
    }
    if (has("ftir_em_hydro") || has("ftir_flat_dry") || has("edxrf_syn_metal")) {
      const r = has("ftir_em_hydro")
        ? lbl("ftir_em_hydro")
        : has("edxrf_syn_metal")
        ? lbl("edxrf_syn_metal")
        : lbl("ftir_flat_dry");
      add("syn_emerald", 4.2, r);
      add("nat_no_oil", -3.5);
    }
    if (has("uvvis_em_810_low")) {
      originHints.push("UV-Vis 810 nm 極弱：符合哥倫比亞沉積熱液型祖母綠特徵");
    }
    if (has("uvvis_em_810_high")) {
      originHints.push("UV-Vis 810 nm 強烈：符合尚比亞／巴西高鐵片岩型產地特徵");
    }
  }

  // --- 翡翠 ---
  if (sop.id === "sop-jadeite") {
    if (has("ftir_jad_a")) {
      add("jad_a", 2.2, lbl("ftir_jad_a"));
      add("jad_b", -2.5, "FTIR 無 3055/4060 灌膠峰");
    }
    if (has("ftir_resin_oil") || has("glis_resin_glow") || has("uv_resin_glow") || has("raman_resin_1608")) {
      const r = has("ftir_resin_oil")
        ? lbl("ftir_resin_oil")
        : has("glis_resin_glow")
        ? lbl("glis_resin_glow")
        : lbl("uv_resin_glow");
      add("jad_b", 4.2, r);
      add("jad_a", -4.0, "檢出酸洗注膠特徵");
    }
    if (has("uvvis_jade_c_dye") || has("ccf_red_alert")) {
      const r = has("uvvis_jade_c_dye") ? lbl("uvvis_jade_c_dye") : lbl("ccf_red_alert");
      add("jad_c", has("uvvis_jade_c_dye") ? 4.4 : 2.8, r);
      add("jad_a", has("uvvis_jade_c_dye") ? -4.2 : -2.4, "檢出 C 貨人工染色徵兆");
    }
    if (has("pl_jade_natural_cr")) {
      add("jad_a", 0.9, lbl("pl_jade_natural_cr"));
    }
    if (has("raman_jade_simulant")) {
      add("jad_sim", 4.8, lbl("raman_jade_simulant"));
      add("jad_a", -4.5, "拉曼確認非硬玉");
    }
  }

  // --- 尖晶石 ---
  if (sop.id === "sop-spinel") {
    if (has("raman_natural_ok")) add("nat_unheated", 2.0, lbl("raman_natural_ok"));
    if (has("pl_spinel_unheated")) {
      add("nat_unheated", 2.8, lbl("pl_spinel_unheated"));
      add("nat_treated", -2.6, "685.5 nm 零聲子線極尖銳且風琴管清晰");
      add("syn_spinel", -2.2);
    }
    if (has("raman_spinel_broad") || has("pl_spinel_heated_syn")) {
      const r = has("pl_spinel_heated_syn") ? lbl("pl_spinel_heated_syn") : lbl("raman_spinel_broad");
      add("nat_treated", 3.8, r);
      add("syn_spinel", 2.2, "峰寬展寬亦見於火焰法合成尖晶石");
      add("nat_unheated", -4.0, "405 FWHM / 685.5 PL 展寬紅移否決天然無燒");
    }
    if (has("ccf_red_alert") || has("uv_chalky_heat")) {
      add("syn_spinel", 2.8, has("ccf_red_alert") ? lbl("ccf_red_alert") : lbl("uv_chalky_heat"));
      add("nat_unheated", -2.4);
    }
    if (has("ftir_resin_oil")) {
      add("nat_treated", 3.5, lbl("ftir_resin_oil"));
      add("nat_unheated", -3.0);
    }
    if (has("edxrf_low_ga_syn") || has("edxrf_pb")) {
      add("syn_spinel", 4.2, has("edxrf_low_ga_syn") ? lbl("edxrf_low_ga_syn") : lbl("edxrf_pb"));
      add("nat_unheated", -3.5);
    }
  }

  // --- 帕拉伊巴 ---
  if (sop.id === "sop-paraiba") {
    if (has("ftir_tou_bo3")) add("nat_paraiba", 1.2, lbl("ftir_tou_bo3"));
    if (has("edxrf_cu_mn")) add("nat_paraiba", 2.4, lbl("edxrf_cu_mn"));
    if (has("uvvis_paraiba_cu")) add("nat_paraiba", 2.2, lbl("uvvis_paraiba_cu"));
    if (has("ftir_apatite_fake")) {
      add("sim_apatite", 4.6, lbl("ftir_apatite_fake"));
      add("nat_paraiba", -4.5);
    }
    if (has("edxrf_no_cu_tourm") || has("uvvis_paraiba_no_cu")) {
      const r = has("edxrf_no_cu_tourm") ? lbl("edxrf_no_cu_tourm") : lbl("uvvis_paraiba_no_cu");
      add("non_cu_or_resin", 4.2, r);
      add("nat_paraiba", -4.2, "未檢出 Cu²⁺ 銅致色，不符帕拉伊巴定義");
    }
    if (has("ftir_resin_oil") || has("raman_resin_1608")) {
      add("non_cu_or_resin", 2.8, "檢出裂隙注膠處理");
      add("nat_paraiba", -1.5);
    }
  }

  // --- 亞歷山大 ---
  if (sop.id === "sop-alexandrite") {
    if (has("ftir_alx_natural")) {
      add("nat_alx", 2.8, lbl("ftir_alx_natural"));
      add("syn_alx", -2.5);
    }
    if (has("pl_alexandrite_cr")) {
      add("nat_alx", 1.2, lbl("pl_alexandrite_cr"));
      add("sim_alx", -3.0, "678.5/680.4 nm PL 排除變色剛玉仿品");
    }
    if (has("ftir_flat_dry") || has("edxrf_syn_metal")) {
      const r = has("edxrf_syn_metal") ? lbl("edxrf_syn_metal") : lbl("ftir_flat_dry");
      add("syn_alx", 4.0, r);
      add("nat_alx", -3.5);
    }
    if (has("raman_alx_corundum_fake")) {
      add("sim_alx", 4.8, lbl("raman_alx_corundum_fake"));
      add("nat_alx", -4.5);
    }
  }

  // --- 珍珠與有機 ---
  if (sop.id === "sop-pearl") {
    if (has("ftir_pearl_natural")) add("nat_pearl", 1.8, lbl("ftir_pearl_natural"));
    if (has("edxrf_pearl_saltwater")) add("nat_pearl", 2.0, lbl("edxrf_pearl_saltwater"));
    if (has("uv_pearl_tahiti_ok")) add("nat_pearl", 1.4, lbl("uv_pearl_tahiti_ok"));
    if (has("uv_pearl_dyed_inert")) {
      add("treated_or_fresh", 3.0, lbl("uv_pearl_dyed_inert"));
      add("nat_pearl", -2.8);
    }
    if (has("ftir_pearl_coated")) {
      add("treated_or_fresh", 3.4, lbl("ftir_pearl_coated"));
      add("sim_or_illegal", 2.4, lbl("ftir_pearl_coated"));
      add("nat_pearl", -3.6);
    }
    if (has("edxrf_pearl_fresh_ag") || has("raman_coral_dyed")) {
      const r = has("edxrf_pearl_fresh_ag") ? lbl("edxrf_pearl_fresh_ag") : lbl("raman_coral_dyed");
      add("treated_or_fresh", 4.0, r);
      add("nat_pearl", -3.8);
    }
  }

  // 3. 整合顯微包裹體 DINOv2 V2 採納結果
  const inc = caseData.adoptedInclusionSummary;
  if (inc) {
    const tag = `${inc.sourceLab} ${inc.id}（${inc.statusZh}｜相似度 ${inc.visualSimPct.toFixed(0)}%）`;
    if (inc.originZh && !/未標|待定|合成|通用/.test(inc.originZh)) {
      originHints.push(`顯微實拍最接近 ${inc.sourceLab} 標樣產地：${inc.originZh}（${inc.id}）`);
    }
    if (inc.statusTag === "natural_unheated") {
      add(templates[0].id, 1.8, `顯微實圖支持天然未加熱：${tag}`);
    } else if (inc.statusTag === "heated" || inc.statusTag === "heated_flux") {
      add("nat_heated", 2.8, `顯微實圖指向加熱：${tag}`);
      add("nat_treated", 2.4, `顯微實圖指向熱處理：${tag}`);
      add(templates[0].id, -2.2, `顯微實圖見加熱特徵`);
    } else if (inc.statusTag === "lead_glass") {
      add("lead_glass", 3.6, `顯微實圖指向鉛玻璃充填：${tag}`);
      add(templates[0].id, -3.2);
    } else if (inc.statusTag === "diffused") {
      add("hpht_be", 3.5, `顯微實圖指向擴散處理：${tag}`);
      add(templates[0].id, -3.2);
    } else if (inc.statusTag === "synthetic") {
      for (const t of templates) {
        if (t.id.includes("syn")) add(t.id, 3.6, `顯微實圖指向合成：${tag}`);
      }
      add(templates[0].id, -3.5);
    } else if (inc.statusTag === "dyed_coated") {
      for (const t of templates) {
        if (t.id.includes("c") || t.id.includes("treated") || t.id.includes("resin")) {
          add(t.id, 2.8, `顯微實圖指向染色／充填：${tag}`);
        }
      }
      add(templates[0].id, -2.6);
    }
  }

  // 4. Softmax 轉為加總 100% 的機率分布（未完成全關時調低溫度避免過度自信！）
  const temp = completionPct >= 80 ? 1.0 : completionPct >= 40 ? 1.35 : 1.75;
  const maxS = Math.max(...templates.map((t) => scores.get(t.id) || 0));
  const exps = templates.map((t) => Math.exp(((scores.get(t.id) || 0) - maxS) / temp));
  const sumExp = exps.reduce((a, b) => a + b, 0) || 1;

  let hypotheses: VerdictHypothesis[] = [];
  if (hasAnyEvidence) {
    const rawList = templates.map((t, i) => ({
      t,
      rawPct: (exps[i] / sumExp) * 100,
    }));
    rawList.sort((a, b) => b.rawPct - a.rawPct);

    let remain = 100;
    hypotheses = rawList.map((item, idx) => {
      const pct =
        idx === rawList.length - 1
          ? Math.max(0, remain)
          : Math.min(98, Math.max(1, Math.round(item.rawPct)));
      remain -= pct;
      return {
        id: item.t.id,
        label: item.t.label,
        subtitle: item.t.subtitle,
        probabilityPct: pct,
        risk: item.t.risk,
        supportingReasons: Array.from(new Set(pros.get(item.t.id) || [])),
        contradictingReasons: Array.from(new Set(cons.get(item.t.id) || [])),
      };
    });
  }

  // 5. 生成「還需要做什麼檢測？」具體行動清單
  const recommendedTests: RecommendedNextTest[] = [];

  for (const st of sop.steps) {
    const d = caseData.stepDecisions[st.id] || "pending";
    if (d === "pending") {
      // 判斷是否為高優先必檢（例如鑽石測出 IIa 後尚未測 GLIS / PL）
      const isCritical =
        (sop.id === "sop-diamond-colorless" && has("ftir_dia_iia") && (st.instrument.includes("GLIS") || st.instrument.includes("拉曼"))) ||
        (sop.id === "sop-ruby" && st.instrument === "EDXRF") ||
        (sop.id === "sop-emerald" && st.instrument.includes("785")) ||
        (sop.id === "sop-paraiba" && st.instrument === "EDXRF") ||
        st.order === 1;

      recommendedTests.push({
        stepId: st.id,
        stepOrder: st.order,
        instrument: st.instrument,
        priority: isCritical ? "critical" : "required",
        reason: isCritical
          ? `關鍵防漏關卡尚未執行：${st.title}`
          : `本流程第 ${st.order} 關尚未檢核：${st.title}`,
        actionHint: st.howToCheck,
      });
    } else if (d === "need_retest") {
      recommendedTests.push({
        stepId: st.id,
        stepOrder: st.order,
        instrument: st.instrument,
        priority: "critical",
        reason: `第 ${st.order} 關標記為「待補測」，需複檢排除疑慮：${st.title}`,
        actionHint: st.redFlagCriteria.replace(/\*\*/g, ""),
      });
    }
  }

  // 跨儀器進階外送／延吉店複檢提醒（依所在分店設備動態判斷！）
  const isBranchStore = branchId !== "yanji";
  const branchName = BRANCH_PROFILES[branchId]?.shortName || "本店";

  if (sop.id === "sop-diamond-colorless" && (has("ftir_dia_iia") || has("id100_refer"))) {
    if (isBranchStore) {
      recommendedTests.push({
        instrument: "調件送【延吉店】補測 GLIS ＋ 532nm PL",
        priority: "critical",
        reason: `${branchName}無 GLIS 與 PL，而本件已觸發 ${has("id100_refer") ? "ID100 REFER" : "FTIR Type IIa"} 高危警訊！`,
        actionHint:
          "請勿於門市放行！請轉送延吉店以 GLIS 查生長紋/磷光 ＋ 532nm PL 排查 737nm SiV⁻ (CVD)、637≫575 (HPHT 改色) 與 883/884 Ni (HPHT 合成)。",
      });
    } else {
      recommendedTests.push({
        instrument: "77K 液態氮低溫 PL / 權威複檢",
        priority: "advanced",
        reason: "檢出 Type IIa 無色鑽石（天然僅佔 <2%，為 HPHT 改色與退火 CVD 最高危族群）",
        actionHint: "若常溫 532nm PL 無法明確排除 737nm SiV⁻ 或 637/575 NV 異常，建議加測 77K 低溫 PL 或送 GIA/SSEF 複驗。",
      });
    }
  }
  if (isBranchStore && sop.id === "sop-diamond-fancy") {
    recommendedTests.push({
      instrument: "調件送【延吉店】補測 GLIS ＋ PL ＋ UV-Vis-NIR",
      priority: has("id100_refer") || has("ftir_dia_iia") ? "critical" : "advanced",
      reason: `${branchName}無 GLIS／PL／UV-Vis；彩鑽最終定名天然原色（尤以粉／藍／綠鑽）須確認 550nm 寬帶、594nm 與 741 GR1`,
      actionHint: "本店先以 FTIR 攔截 H1b/H1c/1450 與 ID100/UV 燈初篩，高單價濃彩鑽放行前建議送延吉店複檢。",
    });
  }
  if (isBranchStore && sop.id === "sop-spinel") {
    recommendedTests.push({
      instrument: "調件送【延吉店】補測 532nm 拉曼 (405 FWHM) ＋ PL (685.5 nm)",
      priority: "advanced",
      reason: `${branchName}無 532nm 拉曼與 PL，無法以儀器量測尖晶石熱處理金標準（405 FWHM 與 685.5 nm 展寬）`,
      actionHint: "本店已可用 FTIR 排注膠、EDXRF 驗 Zn/Ga、CCF＋UV 排合成藍尖晶；若須出具「無燒尖晶石」判定請送延吉店。",
    });
  }
  if (isBranchStore && sop.id === "sop-emerald" && (has("ftir_em_cedar_oil") || has("uv_resin_glow"))) {
    recommendedTests.push({
      instrument: "調件送【延吉店】補測 785nm 單點裂隙拉曼 ＋ GLIS ＋ UV-Vis 810nm",
      priority: "advanced",
      reason: `${branchName}無 785nm 拉曼與 UV-Vis；若懷疑雪松油混充局部環氧樹脂或須產地確認，建議延吉店複檢`,
      actionHint: "本店先以 FTIR 穿透 (3055/2927) ＋ UV 燈裂隙螢光 ＋ EDXRF (Fe/Cs/Mo) 完成主力排查。",
    });
  }
  if (isBranchStore && sop.id === "sop-jadeite" && (has("ccf_red_alert") || has("uv_resin_glow"))) {
    recommendedTests.push({
      instrument: "調件送【延吉店】補測 UV-Vis (630–670 vs 437/691) ＋ 532/785 拉曼",
      priority: "advanced",
      reason: `${branchName}無 UV-Vis 與拉曼；若對 C 貨染色或硬玉／綠輝石定種有疑慮，請送延吉店複檢`,
      actionHint: "本店先以 FTIR 穿透(3055/4060)＋反射指紋＋CCF＋UV 燈＋顯微網紋完成主力篩檢。",
    });
  }
  if (sop.id === "sop-sapphire" && (has("ftir_cor_3309") || has("ftir_flat_dry") || has("glis_chalky") || has("uv_chalky_heat"))) {
    recommendedTests.push({
      instrument: isBranchStore
        ? "二碘甲烷浸液 ／ 必要時送【延吉店】GLIS+UV-Vis 或外送 LIBS 測 Be"
        : "二碘甲烷浸液 ／ LIBS 輕元素 Be 檢測",
      priority: "advanced",
      reason: "偵測到高溫熱處理特徵；FTIR 與 EDXRF 皆無法偵測輕元素 Be（鈹）",
      actionHint: "若為黃／橙／帕帕拉夏或高單價濃藍剛玉，請務必做二碘甲烷浸液確認有無順腰圍擴散色圈，疑慮時送複檢確認。",
    });
  }
  if (sop.id === "sop-pearl") {
    recommendedTests.push({
      instrument: isBranchStore
        ? "染色疑慮送【延吉店】UV-Vis 漫反射 ／ 無核天然珠送 X 光攝影"
        : "X 光攝影（Radiography）",
      priority: "advanced",
      reason: isBranchStore
        ? `${branchName}無 UV-Vis 漫反射；高價黑珠／金珠最終色因確認可送延吉店，天然無核珠須 X 光確認`
        : "高價天然珍珠或無核養殖珠無法單靠表面光譜確認內部結構",
      actionHint: "若宣稱為「天然無核珍珠」，最終定名前須轉送 X 光攝影確認天然同心生長紋。",
    });
  }

  // 優先級排序：critical → required → advanced
  const priOrder = { critical: 0, required: 1, advanced: 2 };
  recommendedTests.sort((a, b) => priOrder[a.priority] - priOrder[b.priority]);

  // 6. 最終防漏放行閘門（吉林／台中店遇 Type IIa 或 ID100 Refer 絕不可自動放行！）
  const branchNeedsYanjiBlock =
    isBranchStore &&
    (sop.id === "sop-diamond-colorless" || sop.id === "sop-diamond-fancy") &&
    (has("ftir_dia_iia") || has("id100_refer"));

  let gateStatus: QuestVerdictReport["gateStatus"] = "incomplete";
  let gateHeadline = `尚未完成全關檢核（已完成 ${completedSteps}/${totalSteps} 關）`;
  let gateDetail = "請依下方「還需要做什麼檢測」補齊未檢與待補測關卡後，系統才會解鎖放行。";

  if (redflagCount > 0 || branchNeedsYanjiBlock) {
    gateStatus = "blocked_redflag";
    gateHeadline = branchNeedsYanjiBlock
      ? `禁止門市直接放行！須調件送【延吉店】補測 GLIS＋PL`
      : `禁止放行！已檢出 ${redflagCount} 關紅旗異常`;
    gateDetail = branchNeedsYanjiBlock
      ? `${branchName}已由 FTIR / ID100 攔截到高危訊號（Type IIa 或 ID100 Refer），超出本店儀器極限，請勿放行並轉送延吉店複檢。`
      : "偵測到處理、合成、仿品或高危異常特徵，請依上方最高機率結論核實揭露或拒收。";
  } else if (passCount === totalSteps && retestCount === 0) {
    gateStatus = "cleared";
    gateHeadline = isBranchStore
      ? `${branchName}全關初檢通過 — 可依門市權限簽核`
      : "全關檢測通過 — 准予簽核放行";
    gateDetail = isBranchStore
      ? `${branchName}現有儀器（FTIR / EDXRF / ID100 / CCF / UV 燈 / 顯微）關卡已全數通過且無紅旗（高單價特殊品項仍請留意下方延吉店複檢建議）。`
      : "本品項全部必檢儀器與顯微排查皆已通過且無紅旗異常（仍請留意下方進階複檢提示）。";
  }

  return {
    hasAnyEvidence,
    completionPct,
    completedSteps,
    totalSteps,
    passCount,
    redflagCount,
    retestCount,
    pendingCount,
    gateStatus,
    gateHeadline,
    gateDetail,
    hypotheses,
    recommendedTests,
    originHints: Array.from(new Set(originHints)),
  };
}

/**
 * 依據目前寶石品項與前段儀器證據，即時推算「尚未拍顯微照前」之可能性報告（供顯微比對區與獨立頁使用）
 */
export function computePrePhotoInstrumentVerdict(params: {
  gemCategory: GemCategoryId | "all";
  instrumentSignals: string[];
  activeSopId?: string;
  stepDecisions?: Record<string, StepDecision>;
  branchId?: BranchId;
}): {
  sop: AntiOversightSop;
  verdict: QuestVerdictReport;
  watchouts: string[];
} | null {
  const { gemCategory, instrumentSignals, activeSopId, stepDecisions, branchId = "yanji" } = params;
  const hasDecisions = Boolean(
    stepDecisions && Object.values(stepDecisions).some((d) => d && d !== "pending")
  );
  if (instrumentSignals.length === 0 && !hasDecisions) return null;

  const inferredSopId =
    activeSopId ||
    (gemCategory !== "all" ? gemCategoryToSopId(gemCategory) : null) ||
    inferSopFromSignals(instrumentSignals);
  const baseSop =
    ANTI_OVERSIGHT_SOPS.find((s) => s.id === inferredSopId) || ANTI_OVERSIGHT_SOPS[0];
  const { sop } = buildBranchAwareSop(baseSop, branchId);

  // 構造等效案件資料（若獨立頁面未傳 stepDecisions，依已勾選儀器證據自動對應各關卡進度）
  const synthetic = createEmptyCase(sop.id);
  synthetic.gemCategory = sop.gemCategory;
  synthetic.instrumentSignals = [...instrumentSignals];
  if (stepDecisions && Object.keys(stepDecisions).length > 0) {
    synthetic.stepDecisions = { ...stepDecisions };
  } else {
    const sigMap = new Map(INSTRUMENT_EVIDENCE_ITEMS.map((i) => [i.id, i]));
    for (const st of sop.steps) {
      const qIds = SOP_STEP_QUICK_SIGNALS[st.id] || [];
      const activeMetas = qIds
        .filter((id) => instrumentSignals.includes(id))
        .map((id) => sigMap.get(id))
        .filter((m): m is NonNullable<typeof m> => Boolean(m));
      if (activeMetas.some((m) => m.severity === "redflag")) {
        synthetic.stepDecisions[st.id] = "redflag";
      } else if (activeMetas.some((m) => m.severity === "warn")) {
        synthetic.stepDecisions[st.id] = "need_retest";
      } else if (activeMetas.some((m) => m.severity === "pass")) {
        synthetic.stepDecisions[st.id] = "pass";
      }
    }
  }

  const verdict = computeQuestVerdict(sop, synthetic, branchId);
  const watchouts = buildInstrumentWatchouts(sop, new Set(instrumentSignals), branchId);
  return { sop, verdict, watchouts };
}

function inferSopFromSignals(signals: string[]): string {
  const s = new Set(signals);
  if (
    s.has("ftir_dia_ia") ||
    s.has("ftir_dia_iia") ||
    s.has("ftir_dia_3123") ||
    s.has("glis_hpht_cross") ||
    s.has("glis_cvd_layer") ||
    s.has("raman_dia_737_hpht") ||
    s.has("pl_dia_natural_ok") ||
    s.has("pl_dia_cvd_737") ||
    s.has("pl_dia_hpht_treated") ||
    s.has("pl_dia_hpht_syn_ni") ||
    s.has("id100_pass") ||
    s.has("id100_refer") ||
    s.has("uv_syn_phosphor")
  ) {
    return "sop-diamond-colorless";
  }
  if (s.has("ftir_dia_irrad") || s.has("uvvis_dia_irrad") || s.has("pl_dia_irrad_gr1")) return "sop-diamond-fancy";
  if (s.has("ftir_leadglass") || s.has("pl_ruby_natural_rline")) return "sop-ruby";
  if (s.has("ftir_cor_hpht") || s.has("glis_chalky") || s.has("uv_chalky_heat") || s.has("uvvis_sp_880")) return "sop-sapphire";
  if (s.has("ftir_em_natural_water") || s.has("ftir_em_cedar_oil") || s.has("ftir_em_hydro") || s.has("uvvis_em_810_low") || s.has("uvvis_em_810_high") || s.has("pl_emerald_cr")) {
    return "sop-emerald";
  }
  if (s.has("ftir_jad_a") || s.has("uvvis_jade_c_dye") || s.has("raman_jade_simulant") || s.has("pl_jade_natural_cr")) return "sop-jadeite";
  if (s.has("raman_spinel_broad") || s.has("pl_spinel_unheated") || s.has("pl_spinel_heated_syn")) return "sop-spinel";
  if (s.has("ftir_tou_bo3") || s.has("ftir_apatite_fake") || s.has("edxrf_cu_mn") || s.has("edxrf_no_cu_tourm") || s.has("uvvis_paraiba_cu")) {
    return "sop-paraiba";
  }
  if (s.has("ftir_alx_natural") || s.has("raman_alx_corundum_fake") || s.has("pl_alexandrite_cr")) return "sop-alexandrite";
  if (s.has("ftir_pearl_natural") || s.has("ftir_pearl_coated") || s.has("edxrf_pearl_saltwater") || s.has("edxrf_pearl_fresh_ag") || s.has("uv_pearl_tahiti_ok") || s.has("uv_pearl_dyed_inert")) {
    return "sop-pearl";
  }
  return "sop-ruby";
}

/** 根據品項、所在分店與已勾選的前段儀器證據，生成「鑑定師現在還必須注意什麼」重點清單 */
export function buildInstrumentWatchouts(
  sop: AntiOversightSop,
  signals: Set<string>,
  branchId: BranchId = "yanji"
): string[] {
  const isBranchStore = branchId !== "yanji";
  const branchName = BRANCH_PROFILES[branchId]?.shortName || "本店";
  const tips: string[] = [sop.criticalWarning];

  if (sop.id === "sop-diamond-colorless") {
    if (signals.has("ftir_dia_ia") || signals.has("id100_pass")) {
      tips.push("雖初測屬 Type Ia / ID100 Pass，仍須核查顯微有無「高鉛玻璃裂隙閃光（Flash Effect）」、直線雷射鑽孔與腰圍刻字。");
    }
    if (signals.has("ftir_dia_iia") || signals.has("id100_refer")) {
      tips.push(
        isBranchStore
          ? `高危警訊：${branchName}無 GLIS 與 PL，凡檢出 Type IIa 或 ID100 REFER 嚴禁門市放行，請調件送【延吉店】補測 GLIS＋532nm PL！`
          : "高危警訊：Type IIa 無色鑽石在未完成 GLIS 紋理與 PL（737 SiV⁻ / 637 vs 575 / 883/884 Ni）全檢前，嚴禁判定為天然未改色！"
      );
    }
  } else if (sop.id === "sop-ruby") {
    if (signals.has("ftir_cor_unheated")) {
      tips.push("顯微務必覆核：莫三比克低溫燒紅寶仍可能保留細絲，須確認微晶體周圍「完全無雪球狀白化爆裂暈圈」且 EDXRF 無 Pb/Bi 才能放心開無燒。");
    }
    if (signals.has("ftir_cor_3309")) {
      tips.push("已出現 3309 系列加熱徵兆：請上 EDXRF 確認是否含 Pb/Bi（防助熔劑癒合或鉛玻璃），顯微看熱蝕程度以判定 GRS H(a)/H(b)/H(c) 分級。");
    }
  } else if (sop.id === "sop-sapphire") {
    if (signals.has("glis_chalky") || signals.has("uv_chalky_heat") || signals.has("ftir_cor_3309") || signals.has("ftir_flat_dry")) {
      tips.push("已見加熱或無水特徵：FTIR 與 EDXRF 測不到輕元素鈹（Be），請務必以二碘甲烷浸液檢查有無順腰圍橘／黃色擴散圈，並確認刻面稜線無深藍鈦擴散網。");
    }
    tips.push("若是帕帕拉夏或無燒黃藍寶，別漏做「長波紫外 5 分鐘＋強白光 15 分鐘」光致變色穩定度測試（防不穩定色心褪色）。");
  } else if (sop.id === "sop-emerald") {
    if (signals.has("ftir_em_natural_water")) {
      tips.push(
        isBranchStore
          ? `${branchName}無 785nm 拉曼與 GLIS：請以長波 365nm UV 燈細查所有開口裂隙有無藍白發光網，並用 EDXRF 排除合成觸媒；疑慮時送延吉店單點拉曼複驗。`
          : "FTIR 穿透無油並不保證局部裂隙完全無樹脂：請用 785nm 拉曼直接對焦表面最大開口裂隙排除 1608 cm⁻¹ 環氧峰，並以 GLIS 確認無亮藍白發光裂隙。"
      );
    }
    if (signals.has("ftir_em_cedar_oil")) {
      tips.push("檢出雪松油訊號：請再留意開口裂隙有無混充人工環氧樹脂，並評估淨度優化分級。");
    }
  } else if (sop.id === "sop-jadeite") {
    if (signals.has("ftir_jad_a")) {
      tips.push(
        isBranchStore
          ? `${branchName}無 UV-Vis：FTIR 僅排除 B 貨注膠，請務必搭配 CCF 濾色鏡、長波 UV 燈與顯微透射（查裂隙絲網染料）排查 C 貨，高價件疑慮送延吉店測 UV-Vis！`
          : "FTIR 僅排除 B 貨注膠：必須補測 UV-Vis（630–670 寬染帶）與顯微透射（裂隙絲網染料）才能排除 C 貨染色，且厚件須留意近紅外 4060/4620 區。"
      );
    }
  } else if (sop.id === "sop-spinel") {
    tips.push(
      isBranchStore
        ? `${branchName}無 532nm 拉曼與 PL：本店可用 FTIR 排注膠、EDXRF 驗 Zn/Ga、CCF 排鈷藍合成，但無法判定尖晶石「無燒／有燒」，高價件須送【延吉店】測 405 FWHM＋685.5 PL！`
        : "尖晶石顯微未見爆裂不代表無燒：務必以 532nm 拉曼確認 405 cm⁻¹ FWHM（天然無燒約 6–9 cm⁻¹）與 PL 685.5 nm 尖銳度（>687 nm 展寬即有燒／合成）。"
    );
  } else if (sop.id === "sop-paraiba") {
    tips.push(
      isBranchStore
        ? `${branchName}具備核心兩機：先以 FTIR 反射 1340/1280 BO₃ 攔截磷灰石，再以 EDXRF 確認 Cu 銅＋Mn 錳即可完成主力定名（需 700/900nm UV-Vis 詳查時可送延吉店）。`
        : "定名帕拉伊巴必須三條件全過：FTIR/拉曼確認碧璽（非磷灰石）＋ EDXRF 檢出 Cu 銅＋Mn 錳 ＋ UV-Vis 見 700/900 nm Cu²⁺ 雙帶。"
    );
  } else if (sop.id === "sop-alexandrite") {
    tips.push("合成亞歷山大石折射率與天然相同：須結合 FTIR 4150/2403/2163 結構氫三峰與 EDXRF 排除 Mo/Pt/Pb（延吉店再補拉曼 935＋PL 680.4 nm）。");
  } else if (sop.id === "sop-pearl") {
    tips.push(
      isBranchStore
        ? `${branchName}以 FTIR 反射排覆膜＋EDXRF (Sr/Mn/Ag) 分海水淡水＋365nm UV 燈查大溪地暗紅螢光；高價黑珠染色疑慮送延吉店測 UV-Vis 700nm 谷。`
        : "海水珠與淡水珠必查 EDXRF（Sr/Mn/Ag）；宣稱天然無核珍珠必須送 X 光攝影確認內部同心結構。"
    );
  }

  return Array.from(new Set(tips));
}
