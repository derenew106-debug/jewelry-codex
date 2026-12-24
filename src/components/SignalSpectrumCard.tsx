"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { Check, ExternalLink } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { PILL_SPRING } from "@/lib/motion-presets";
import { ALL_FTIR_SPECTRA, generateSyntheticFtirCurve, getMeasuredFtirMeta } from "@/data/ftir-all";
import { REAL_UVVIS_SPECTRA } from "@/data/real-spectra-measured";
import { PL_SPECTRUM_BY_SIGNAL, type PlSpectrumEntry } from "@/data/pl-spectra";
import type { InstrumentEvidenceItem } from "@/lib/inclusion-analyzer";
import type { GemCategoryId } from "@/types/codex";

interface SignalSpectrumCardProps {
  signal: InstrumentEvidenceItem;
  gemCategory: GemCategoryId | "all";
  active: boolean;
  onToggle: () => void;
}

/** 依目前寶石與證據 ID 精準映射對應的 98 張法典 FTIR 圖譜代碼與實測顯示波段 */
function resolveFtirMapping(
  signalId: string,
  gemCategory: GemCategoryId | "all"
): {
  code: string;
  minW: number;
  maxW: number;
  yMode: "transmittance" | "reflectance";
  highlightLabels?: Array<{ wn: number; text: string; alert?: boolean }>;
} | null {
  switch (signalId) {
    case "ftir_cor_unheated":
      if (gemCategory === "sapphire")
        return { code: "COR-T04", minW: 1500, maxW: 4000, yMode: "transmittance" };
      if (gemCategory === "spinel")
        return { code: "SPI-T01", minW: 2000, maxW: 4000, yMode: "transmittance" };
      return { code: "COR-T01", minW: 1500, maxW: 4000, yMode: "transmittance" };
    case "ftir_cor_3309":
      return { code: "COR-T05", minW: 1500, maxW: 4000, yMode: "transmittance" };
    case "ftir_cor_hpht":
      return { code: "COR-T06", minW: 1500, maxW: 4000, yMode: "transmittance" };
    case "ftir_leadglass":
      return { code: "COR-T08", minW: 1500, maxW: 4000, yMode: "transmittance" };
    case "ftir_flat_dry":
      if (gemCategory === "emerald")
        return {
          code: "EME-T06",
          minW: 2000,
          maxW: 6000,
          yMode: "transmittance",
          highlightLabels: [
            { wn: 5270, text: "無5270水!", alert: true },
            { wn: 3650, text: "無水谷!", alert: true },
          ],
        };
      if (gemCategory === "alexandrite")
        return {
          code: "ALX-T02",
          minW: 1800,
          maxW: 4600,
          yMode: "transmittance",
          highlightLabels: [
            { wn: 4150, text: "無4150", alert: true },
            { wn: 2403, text: "無2403/2163", alert: true },
          ],
        };
      return {
        code: "COR-T10",
        minW: 1500,
        maxW: 4000,
        yMode: "transmittance",
        highlightLabels: [{ wn: 3300, text: "全平坦無礦物峰", alert: true }],
      };
    case "ftir_em_natural_water":
      return {
        code: "EME-T01",
        minW: 2000,
        maxW: 6000,
        yMode: "transmittance",
        highlightLabels: [
          { wn: 5270, text: "5270水" },
          { wn: 3650, text: "水飽和貼底" },
          { wn: 2930, text: "無油光滑" },
          { wn: 2359, text: "CO₂" },
        ],
      };
    case "ftir_em_cedar_oil":
      return {
        code: "EME-T03",
        minW: 2000,
        maxW: 4000,
        yMode: "transmittance",
        highlightLabels: [
          { wn: 3650, text: "水飽和" },
          { wn: 2927, text: "2960/2927/2872油", alert: true },
        ],
      };
    case "ftir_em_hydro":
      return {
        code: "EME-T07",
        minW: 2000,
        maxW: 6000,
        yMode: "transmittance",
        highlightLabels: [
          { wn: 5270, text: "5270水" },
          { wn: 2990, text: "2990/2815/2680氯!", alert: true },
        ],
      };
    case "ftir_resin_oil":
      if (gemCategory === "jadeite")
        return { code: "JAD-T03", minW: 2000, maxW: 4000, yMode: "transmittance" };
      if (gemCategory === "emerald")
        return {
          code: "EME-T04",
          minW: 2000,
          maxW: 4000,
          yMode: "transmittance",
          highlightLabels: [
            { wn: 3650, text: "水飽和" },
            { wn: 3055, text: "3055苯環!", alert: true },
            { wn: 2927, text: "2927膠", alert: true },
          ],
        };
      if (gemCategory === "spinel")
        return { code: "SPI-T02", minW: 1500, maxW: 3600, yMode: "transmittance" };
      if (gemCategory === "tourmaline")
        return { code: "TOU-T02", minW: 1500, maxW: 3600, yMode: "transmittance" };
      return { code: "COR-T09", minW: 1500, maxW: 3600, yMode: "transmittance" };
    case "ftir_jad_a":
      return { code: "JAD-T01", minW: 2000, maxW: 4000, yMode: "transmittance" };
    case "ftir_dia_ia":
      return {
        code: "DIA-T01",
        minW: 1000,
        maxW: 4000,
        yMode: "transmittance",
        highlightLabels: [
          { wn: 3107, text: "3107" },
          { wn: 2030, text: "雙聲子" },
          { wn: 1282, text: "1282/1175氮" },
        ],
      };
    case "ftir_dia_iia":
      return {
        code: "DIA-T08",
        minW: 1000,
        maxW: 4000,
        yMode: "transmittance",
        highlightLabels: [
          { wn: 2030, text: "雙聲子" },
          { wn: 1220, text: "1332-1000全平(IIa!)", alert: true },
        ],
      };
    case "ftir_dia_3123":
      return {
        code: "DIA-T10",
        minW: 1000,
        maxW: 4000,
        yMode: "transmittance",
        highlightLabels: [
          { wn: 3123, text: "3123 CVD!", alert: true },
          { wn: 2030, text: "雙聲子" },
          { wn: 1220, text: "無氮" },
        ],
      };
    case "ftir_dia_irrad":
      return {
        code: "DIA-T09",
        minW: 1000,
        maxW: 5600,
        yMode: "transmittance",
        highlightLabels: [
          { wn: 5165, text: "5165 H1c!", alert: true },
          { wn: 4935, text: "4935 H1b!", alert: true },
          { wn: 1450, text: "1450 H1a!", alert: true },
        ],
      };
    case "ftir_alx_natural":
      return { code: "ALX-T01", minW: 1800, maxW: 4600, yMode: "transmittance" };
    case "ftir_tou_bo3":
      return { code: "TOU-R01", minW: 400, maxW: 1600, yMode: "reflectance" };
    case "ftir_apatite_fake":
      return { code: "APA-R01", minW: 400, maxW: 1600, yMode: "reflectance" };
    case "ftir_pearl_natural":
      return { code: "PRL-R01", minW: 400, maxW: 1800, yMode: "reflectance" };
    case "ftir_pearl_coated":
      return { code: "PRL-R02", minW: 400, maxW: 3400, yMode: "reflectance" };
    default:
      return null;
  }
}

/** 迷你實機風格 FTIR 圖譜（直接使用 GIA/SSEF 實測物理曲線模型） */
function MiniFtirSvg({
  code,
  minW,
  maxW,
  yMode,
  severity,
  highlightLabels,
}: {
  code: string;
  minW: number;
  maxW: number;
  yMode: "transmittance" | "reflectance";
  severity: "pass" | "warn" | "redflag";
  highlightLabels?: Array<{ wn: number; text: string; alert?: boolean }>;
}) {
  const entry = useMemo(() => ALL_FTIR_SPECTRA.find((s) => s.code === code), [code]);

  const { pathD, markers, oilWindowRect } = useMemo(() => {
    if (!entry)
      return {
        pathD: "",
        markers: [] as Array<{ x: number; label: string; diag: boolean }>,
        oilWindowRect: null as { x: number; w: number } | null,
      };
    const pts = generateSyntheticFtirCurve(entry, {
      minWavenumber: minW,
      maxWavenumber: maxW,
      step: Math.max(6, Math.round((maxW - minW) / 170)),
      yAxisMode: yMode,
    });
    const padL = 24;
    const padR = 10;
    const padT = 16;
    const padB = 22;
    const plotW = 320 - padL - padR;
    const plotH = 128 - padT - padB;

    const xOf = (wn: number) => padL + ((maxW - wn) / (maxW - minW)) * plotW;
    // 穿透模式統一用真實 0% ~ 100% 座標，讓 0% 飽和貼底谷真的貼在底線上！
    const yOf = (val: number) => {
      const clamped = Math.max(0, Math.min(100, val));
      return padT + (1 - clamped / 100) * plotH;
    };

    const d = pts
      .map((p, i) => `${i === 0 ? "M" : "L"}${xOf(p.x).toFixed(1)},${yOf(p.y).toFixed(1)}`)
      .join(" ");

    const mks = highlightLabels
      ? highlightLabels
          .filter((h) => h.wn >= minW && h.wn <= maxW)
          .map((h) => ({
            x: xOf(h.wn),
            label: h.text,
            diag: !!h.alert,
          }))
      : entry.peaks
          .filter((pk) => pk.pos >= minW && pk.pos <= maxW)
          .slice(0, 4)
          .map((pk) => ({
            x: xOf(pk.pos),
            label: String(pk.pos),
            diag: !!pk.diagnostic,
          }));

    // 祖母綠與翡翠於 3100–2800 標出淡色 C-H 油/膠檢測區
    let winRect: { x: number; w: number } | null = null;
    if (
      yMode === "transmittance" &&
      (entry.gemCategory === "emerald" || entry.gemCategory === "jadeite") &&
      maxW >= 3100 &&
      minW <= 2800
    ) {
      const xL = xOf(3100);
      const xR = xOf(2800);
      winRect = { x: xL, w: Math.max(4, xR - xL) };
    }

    return { pathD: d, markers: mks, oilWindowRect: winRect };
  }, [entry, minW, maxW, yMode, highlightLabels]);

  const strokeColor =
    severity === "redflag" ? "#b91c1c" : severity === "warn" ? "#b45309" : "#111827";

  return (
    <svg viewBox="0 0 320 128" className="w-full h-28 bg-white block select-none">
      <rect x="24" y="16" width="286" height="90" fill="#ffffff" stroke="#111827" strokeWidth="1" />
      {/* 3100-2800 有機油/膠關鍵檢測窗底色 */}
      {oilWindowRect && (
        <rect
          x={oilWindowRect.x}
          y="16.5"
          width={oilWindowRect.w}
          height="89"
          fill="#fef9c3"
          fillOpacity="0.55"
        />
      )}
      <line x1="24" y1="61" x2="310" y2="61" stroke="#e5e7eb" strokeWidth="0.7" strokeDasharray="3 3" />

      {/* 關鍵波數標註（自動夾邊不裁切） */}
      {markers.map((m, idx) => {
        const clampedTextX = Math.max(44, Math.min(288, m.x));
        return (
          <g key={idx}>
            <line
              x1={m.x}
              y1="16"
              x2={m.x}
              y2="106"
              stroke={m.diag ? "#dc2626" : "#9ca3af"}
              strokeWidth={m.diag ? "0.85" : "0.6"}
              strokeDasharray="2 2"
            />
            <text
              x={clampedTextX}
              y="12"
              textAnchor="middle"
              fontSize="7.8"
              fontWeight={m.diag ? "700" : "600"}
              fill={m.diag ? "#b91c1c" : "#374151"}
            >
              {m.label}
            </text>
          </g>
        );
      })}

      {/* 真實物理光譜曲線 */}
      {pathD && <path d={pathD} fill="none" stroke={strokeColor} strokeWidth="1.45" />}

      {/* 座標軸刻度 */}
      <text x="24" y="119" fontSize="8.5" fill="#374151" fontFamily="monospace">
        {maxW}
      </text>
      <text x="167" y="119" textAnchor="middle" fontSize="8.2" fill="#4b5563" fontFamily="monospace">
        {Math.round((maxW + minW) / 2)} cm⁻¹ ({yMode === "reflectance" ? "%R" : "%T 穿透"})
      </text>
      <text x="310" y="119" textAnchor="end" fontSize="8.5" fill="#374151" fontFamily="monospace">
        {minW}
      </text>
      <text x="11" y="24" textAnchor="middle" fontSize="7" fill="#6b7280" fontFamily="monospace">
        100
      </text>
      <text x="14" y="105" textAnchor="middle" fontSize="7" fill="#6b7280" fontFamily="monospace">
        0
      </text>
    </svg>
  );
}

/** 高斯／洛倫茲曲線繪圖器（支援向上吸收 Abs 與向下漫反射谷 %R） */
function buildSpectrumPath(
  minX: number,
  maxX: number,
  peaks: Array<{ pos: number; height: number; width: number }>,
  options?: {
    baseline?: number;
    slope?: number;
    invertedReflectance?: boolean;
    uvEdge?: { cutoff: number; steepness: number; weight: number };
  }
): string {
  const padL = 24;
  const padR = 10;
  const padT = 16;
  const padB = 22;
  const plotW = 320 - padL - padR;
  const plotH = 128 - padT - padB;
  const samples = 150;
  const baseline = options?.baseline ?? 6;
  const slope = options?.slope ?? 0;
  const inverted = options?.invertedReflectance ?? false;

  let d = "";
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const xVal = minX + t * (maxX - minX);
    let yVal = inverted ? 86 - slope * t : baseline + slope * t;

    if (options?.uvEdge) {
      const { cutoff, steepness, weight } = options.uvEdge;
      const edge = weight / (1 + Math.exp((xVal - cutoff) / steepness));
      yVal += inverted ? -edge : edge;
    }

    for (const pk of peaks) {
      const dist = (xVal - pk.pos) / pk.width;
      const contrib = pk.height * Math.exp(-0.5 * dist * dist);
      yVal += inverted ? -contrib : contrib;
    }
    const clamped = Math.max(2, Math.min(97, yVal));
    const px = padL + t * plotW;
    const py = padT + (1 - clamped / 100) * plotH;
    d += `${i === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)} `;
  }
  return d;
}

/** 專屬 PL（Photoluminescence 光致發光）高精細實機風格光譜圖（波長 nm，含 ZPL 零聲子線與聲子邊帶） */
export function MiniPlSvg({
  entry,
  severity,
  tall = false,
}: {
  entry: PlSpectrumEntry;
  severity: "pass" | "warn" | "redflag";
  tall?: boolean;
}) {
  const padL = 26;
  const padR = 10;
  const padT = 18;
  const padB = 22;
  const W = 340;
  const H = tall ? 168 : 132;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const samples = 190;

  const xOf = (nm: number) =>
    padL + ((nm - entry.minNm) / Math.max(1, entry.maxNm - entry.minNm)) * plotW;

  let pathD = "";
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const nm = entry.minNm + t * (entry.maxNm - entry.minNm);
    let y = 5 + (entry.backgroundSlope ? entry.backgroundSlope * t : 0);

    if (entry.sidebands) {
      for (const sb of entry.sidebands) {
        const d = (nm - sb.nm) / sb.width;
        y += sb.height * Math.exp(-0.5 * d * d);
      }
    }
    for (const pk of entry.peaks) {
      const d = (nm - pk.nm) / pk.width;
      // 零聲子線採用高斯＋洛倫茲混和輪廓，更接近實測 PL 尖峰質感
      const lorentz = 1 / (1 + d * d);
      const gauss = Math.exp(-0.5 * d * d);
      y += pk.height * (0.65 * gauss + 0.35 * lorentz);
    }
    const clamped = Math.max(2, Math.min(97, y));
    const px = padL + t * plotW;
    const py = padT + (1 - clamped / 100) * plotH;
    pathD += `${i === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)} `;
  }

  const stroke =
    severity === "redflag" ? "#b91c1c" : severity === "warn" ? "#b45309" : "#0f766e";

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={`w-full ${tall ? "h-40 sm:h-44" : "h-28"} bg-white block select-none`}
    >
      <rect
        x={padL}
        y={padT}
        width={plotW}
        height={plotH}
        fill="#ffffff"
        stroke="#111827"
        strokeWidth="1"
      />
      <line
        x1={padL}
        y1={padT + plotH * 0.5}
        x2={padL + plotW}
        y2={padT + plotH * 0.5}
        stroke="#e5e7eb"
        strokeWidth="0.7"
        strokeDasharray="3 3"
      />
      {entry.peaks
        .filter((p) => p.label && p.nm >= entry.minNm && p.nm <= entry.maxNm)
        .map((p, idx) => {
          const x = xOf(p.nm);
          const tx = Math.max(padL + 24, Math.min(padL + plotW - 24, x));
          return (
            <g key={idx}>
              <line
                x1={x}
                y1={padT}
                x2={x}
                y2={padT + plotH}
                stroke={p.alert ? "#dc2626" : "#9ca3af"}
                strokeWidth={p.alert ? "0.9" : "0.65"}
                strokeDasharray="2 2"
              />
              <text
                x={tx}
                y="12"
                textAnchor="middle"
                fontSize="8"
                fontWeight="700"
                fill={p.alert ? "#b91c1c" : "#1f2937"}
              >
                {p.label}
              </text>
            </g>
          );
        })}

      <path d={pathD} fill="none" stroke={stroke} strokeWidth="1.5" />

      <text x={padL} y={H - 6} fontSize="8.2" fill="#374151" fontFamily="monospace">
        {entry.minNm} nm
      </text>
      <text
        x={padL + plotW / 2}
        y={H - 6}
        textAnchor="middle"
        fontSize="8"
        fill="#374151"
        fontWeight="600"
        fontFamily="monospace"
      >
        {entry.laserNm} PL 光致發光 ({entry.code})
      </text>
      <text x={padL + plotW} y={H - 6} textAnchor="end" fontSize="8.2" fill="#374151" fontFamily="monospace">
        {entry.maxNm} nm
      </text>
      <text
        x="12"
        y={padT + plotH / 2}
        textAnchor="middle"
        fontSize="7.5"
        fill="#6b7280"
        transform={`rotate(-90 12 ${padT + plotH / 2})`}
      >
        PL 強度
      </text>
    </svg>
  );
}

/** 繪製 拉曼/PL、EDXRF、UV-Vis-NIR、GLIS、ID100、UV 燈與 CCF 濾色鏡之權威實測風格視覺圖譜 */
function MiniOtherInstrumentSvg({
  signalId,
  gemCategory,
  severity,
}: {
  signalId: string;
  gemCategory: GemCategoryId | "all";
  severity: "pass" | "warn" | "redflag";
}) {
  // === 0A. ID100 鑽石篩檢儀讀數畫面 ===
  if (signalId.startsWith("id100_")) {
    const isPass = signalId === "id100_pass";
    return (
      <svg viewBox="0 0 320 120" className="w-full h-24 bg-[#0f172a] block select-none">
        <rect x="8" y="8" width="304" height="104" rx="4" fill="#0b1220" stroke={isPass ? "#22c55e" : "#ef4444"} strokeWidth="1.5" />
        <text x="20" y="26" fontSize="8.5" fontWeight="700" fill="#94a3b8" fontFamily="monospace">
          GIA iD100® SCREENING READOUT
        </text>
        <rect x="20" y="38" width="102" height="44" rx="3" fill={isPass ? "#14532d" : "#7f1d1d"} stroke={isPass ? "#4ade80" : "#f87171"} strokeWidth="1.2" />
        <text x="71" y="67" textAnchor="middle" fontSize="20" fontWeight="800" fill={isPass ? "#86efac" : "#fecaca"} fontFamily="monospace">
          {isPass ? "PASS" : "REFER"}
        </text>
        <text x="136" y="54" fontSize="10.5" fontWeight="700" fill="#f8fafc">
          {isPass ? "天然 Type Ia 鑽石" : "高危轉介 — 門市禁止放行"}
        </text>
        <text x="136" y="72" fontSize="8.5" fill={isPass ? "#bbf7d0" : "#fca5a5"}>
          {isPass ? "檢出天然 N3 螢光特徵" : "可能為 CVD / HPHT / Type IIa"}
        </text>
        <text x="20" y="102" fontSize="8" fill="#cbd5e1">
          {isPass ? "仍須配合 FTIR 與顯微確認無裂隙充填、雷射孔" : "請立即調件送【延吉店】補測 GLIS ＋ 532nm PL！"}
        </text>
      </svg>
    );
  }

  // === 0B. 長短波 UV 燈 (365/254nm) 暗箱螢光／磷光對照 ===
  if (signalId.startsWith("uv_")) {
    if (signalId === "uv_chalky_heat") {
      return (
        <svg viewBox="0 0 320 124" className="w-full h-28 bg-black block select-none">
          <defs>
            <radialGradient id="uvChalky" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.95" />
              <stop offset="65%" stopColor="#38bdf8" stopOpacity="0.58" />
              <stop offset="100%" stopColor="#082f49" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="320" height="124" fill="#030712" />
          <ellipse cx="160" cy="62" rx="90" ry="40" fill="url(#uvChalky)" />
          <text x="8" y="15" fontSize="8.8" fontWeight="700" fill="#fca5a5">短波 254nm UV 燈：白堊狀藍白／青白霧光</text>
          <text x="8" y="116" fontSize="8.2" fill="#bae6fd">藍寶石高溫熱處理強烈證據（門市替代 GLIS）</text>
        </svg>
      );
    }
    if (signalId === "uv_resin_glow") {
      return (
        <svg viewBox="0 0 320 124" className="w-full h-28 bg-black block select-none">
          <rect width="320" height="124" fill="#050b14" />
          <ellipse cx="160" cy="62" rx="92" ry="40" fill="#064e3b" fillOpacity="0.35" stroke="#34d399" strokeWidth="1" />
          <g stroke="#7dd3fc" strokeWidth="2.1" fill="none">
            <polyline points="82,54 124,42 162,68 206,45 242,66" />
            <polyline points="94,82 140,74 184,90 230,72" />
            <line x1="124" y1="42" x2="140" y2="74" />
            <line x1="162" y1="68" x2="184" y2="90" />
          </g>
          <text x="8" y="15" fontSize="8.8" fontWeight="700" fill="#fca5a5">長波 365nm UV 燈：裂隙亮藍白／黃白螢光網</text>
          <text x="8" y="116" fontSize="8.2" fill="#93c5fd">翡翠 B 貨灌膠、祖母綠／紅寶裂隙注膠佐證</text>
        </svg>
      );
    }
    if (signalId === "uv_syn_phosphor") {
      return (
        <svg viewBox="0 0 320 124" className="w-full h-28 bg-black block select-none">
          <rect width="320" height="124" fill="#070a14" />
          <circle cx="102" cy="62" r="34" fill="#0d9488" fillOpacity="0.55" stroke="#5eead4" strokeWidth="1.4" />
          <text x="102" y="65" textAnchor="middle" fontSize="9" fontWeight="700" fill="#ccfbf1">持續藍綠磷光</text>
          <circle cx="218" cy="62" r="34" fill="#ea580c" fillOpacity="0.55" stroke="#fdba74" strokeWidth="1.4" />
          <text x="218" y="65" textAnchor="middle" fontSize="9" fontWeight="700" fill="#ffedd5">強橘紅螢光</text>
          <text x="8" y="15" fontSize="8.8" fontWeight="700" fill="#fca5a5">UV 燈異常：關燈持續磷光 (HPHT) 或強橘紅 (CVD)</text>
          <text x="8" y="116" fontSize="8.2" fill="#fcd34d">請送延吉店補測 GLIS ＋ 532nm PL 確認！</text>
        </svg>
      );
    }
    if (signalId === "uv_ruby_syn_bright") {
      return (
        <svg viewBox="0 0 320 124" className="w-full h-28 bg-black block select-none">
          <defs>
            <radialGradient id="uvRubyFlare" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fecaca" stopOpacity="1" />
              <stop offset="55%" stopColor="#ef4444" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#450a0a" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="320" height="124" fill="#0c0404" />
          <ellipse cx="160" cy="62" rx="84" ry="38" fill="url(#uvRubyFlare)" />
          <text x="8" y="15" fontSize="8.8" fontWeight="700" fill="#fca5a5">短波 254nm UV 燈：刺眼超強紅螢光（且極淨無包體）</text>
          <text x="8" y="116" fontSize="8.2" fill="#fecaca">警覺火焰法合成紅寶／助熔劑合成祖母綠（必對照 EDXRF）</text>
        </svg>
      );
    }
    if (signalId === "uv_pearl_tahiti_ok" || signalId === "uv_pearl_dyed_inert") {
      const ok = signalId === "uv_pearl_tahiti_ok";
      return (
        <svg viewBox="0 0 320 124" className="w-full h-28 bg-black block select-none">
          <rect width="320" height="124" fill="#09090b" />
          <circle
            cx="160"
            cy="62"
            r="34"
            fill={ok ? "#7f1d1d" : "#27272a"}
            stroke={ok ? "#f87171" : "#71717a"}
            strokeWidth="1.6"
          />
          <circle cx="148" cy="50" r="9" fill={ok ? "#fca5a5" : "#a1a1aa"} fillOpacity="0.35" />
          <text x="8" y="15" fontSize="8.8" fontWeight="700" fill={ok ? "#86efac" : "#fca5a5"}>
            {ok ? "365nm UV 燈：大溪地天然暗紅／棕紅螢光" : "365nm UV 燈：死黑惰性／灰綠光或刺眼增白藍光"}
          </text>
          <text x="8" y="116" fontSize="8.2" fill="#d4d4d8">
            {ok ? "天然紫質色素特徵（搭配 EDXRF 高 Sr 無 Ag）" : "警覺染色黑珠或螢光漂白，建議送延吉店 UV-Vis 複檢"}
          </text>
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 320 124" className="w-full h-28 bg-black block select-none">
        <rect width="320" height="124" fill="#090d16" />
        <ellipse cx="160" cy="62" rx="74" ry="32" fill="#1e293b" fillOpacity="0.6" stroke="#60a5fa" strokeWidth="1.2" strokeOpacity="0.55" />
        <text x="8" y="15" fontSize="8.8" fontWeight="700" fill="#86efac">UV 燈 (365/254nm)：反應自然，無異常發光／磷光</text>
        <text x="8" y="116" fontSize="8.2" fill="#9ca3af">無白堊霧光、無注膠亮網、關燈無持續磷光</text>
      </svg>
    );
  }

  // === 0C. CCF 查爾斯濾色鏡目鏡視覺對照 ===
  if (signalId.startsWith("ccf_")) {
    const isRedAlert = signalId === "ccf_red_alert";
    const isNoRed = signalId === "ccf_no_red_simulant";
    return (
      <svg viewBox="0 0 320 120" className="w-full h-24 bg-[#111827] block select-none">
        <rect width="320" height="120" fill="#111827" />
        <circle cx="72" cy="60" r="36" fill="#0f172a" stroke="#475569" strokeWidth="3" />
        <ellipse
          cx="72"
          cy="60"
          rx="20"
          ry="14"
          fill={isRedAlert ? "#dc2626" : isNoRed ? "#374151" : "#15803d"}
          stroke={isRedAlert ? "#fca5a5" : isNoRed ? "#9ca3af" : "#86efac"}
          strokeWidth="1.5"
        />
        <text x="72" y="110" textAnchor="middle" fontSize="7.8" fill="#cbd5e1">CCF 目鏡視角</text>
        <text x="122" y="42" fontSize="10" fontWeight="700" fill={isRedAlert ? "#fca5a5" : isNoRed ? "#fde047" : "#86efac"}>
          {isRedAlert
            ? "CCF 下呈現刺眼鮮紅／亮粉紅！"
            : isNoRed
            ? "CCF 下暗沉無含鉻紅反應"
            : "CCF 濾色鏡反應符合該寶石常態"}
        </text>
        <text x="122" y="62" fontSize="8.4" fill="#e2e8f0">
          {isRedAlert
            ? "藍寶防鈷藍合成尖晶／玻璃；翡翠防 C 貨染色"
            : isNoRed
            ? "紅寶／亞歷山大須防石榴石、紅碧璽或玻璃仿品"
            : "未見異常仿品或典型染色反應"}
        </text>
        <text x="122" y="82" fontSize="7.8" fill="#94a3b8">
          強白熾燈（非 LED）貼近樣本觀察，須搭配 FTIR/EDXRF
        </text>
      </svg>
    );
  }

  // === 1. GLIS 超短波螢光／磷光暗室成像 ===
  if (signalId.startsWith("glis_")) {
    if (signalId === "glis_hpht_cross") {
      return (
        <svg viewBox="0 0 320 128" className="w-full h-28 bg-black block select-none">
          <rect width="320" height="128" fill="#050816" />
          <polygon points="160,14 222,64 160,114 98,64" fill="#0d9488" fillOpacity="0.45" stroke="#5eead4" strokeWidth="1.4" />
          <polygon points="124,29 196,29 196,99 124,99" fill="#0284c7" fillOpacity="0.35" stroke="#7dd3fc" strokeWidth="1.2" />
          <line x1="160" y1="14" x2="160" y2="114" stroke="#99f6e4" strokeWidth="1.4" />
          <line x1="98" y1="64" x2="222" y2="64" stroke="#99f6e4" strokeWidth="1.4" />
          <polygon points="160,45 179,64 160,83 141,64" fill="#ccfbf1" fillOpacity="0.72" />
          <text x="8" y="15" fontSize="8.8" fontWeight="700" fill="#fca5a5">GLIS：立方八面體十字分區＋持續藍綠磷光</text>
          <text x="8" y="120" fontSize="8.2" fill="#99f6e4">HPHT 合成鑽石（GIA DiamondView/GLIS）</text>
        </svg>
      );
    }
    if (signalId === "glis_cvd_layer") {
      return (
        <svg viewBox="0 0 320 128" className="w-full h-28 bg-black block select-none">
          <rect width="320" height="128" fill="#180710" />
          <ellipse cx="160" cy="64" rx="88" ry="42" fill="#ea580c" fillOpacity="0.48" stroke="#fdba74" strokeWidth="1.2" />
          {[34, 46, 58, 70, 82, 94].map((y) => (
            <line key={y} x1="78" y1={y} x2="242" y2={y} stroke="#fda4af" strokeWidth="2.2" strokeOpacity="0.68" />
          ))}
          <text x="8" y="15" fontSize="8.8" fontWeight="700" fill="#fca5a5">GLIS：平行層狀生長紋＋橘紅／粉紅 NV 螢光</text>
          <text x="8" y="120" fontSize="8.2" fill="#fed7aa">CVD 實驗室合成／退火特徵</text>
        </svg>
      );
    }
    if (signalId === "glis_chalky") {
      return (
        <svg viewBox="0 0 320 128" className="w-full h-28 bg-black block select-none">
          <defs>
            <radialGradient id="chalkyGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.95" />
              <stop offset="65%" stopColor="#38bdf8" stopOpacity="0.58" />
              <stop offset="100%" stopColor="#082f49" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="320" height="128" fill="#030712" />
          <ellipse cx="160" cy="64" rx="92" ry="44" fill="url(#chalkyGlow)" />
          <ellipse cx="160" cy="64" rx="56" ry="25" fill="#f0f9ff" fillOpacity="0.45" />
          <text x="8" y="15" fontSize="8.8" fontWeight="700" fill="#fca5a5">GLIS：白堊狀（粉筆灰）藍白／青白螢光</text>
          <text x="8" y="120" fontSize="8.2" fill="#bae6fd">藍寶石高溫熱處理強烈證據（Ti-空位中心）</text>
        </svg>
      );
    }
    if (signalId === "glis_resin_glow") {
      return (
        <svg viewBox="0 0 320 128" className="w-full h-28 bg-black block select-none">
          <rect width="320" height="128" fill="#050b14" />
          <ellipse cx="160" cy="64" rx="95" ry="42" fill="#064e3b" fillOpacity="0.38" stroke="#34d399" strokeWidth="1" />
          <g stroke="#7dd3fc" strokeWidth="2.1" fill="none">
            <polyline points="80,55 122,44 162,70 205,46 244,68" />
            <polyline points="92,84 138,76 184,92 232,74" />
            <line x1="122" y1="44" x2="138" y2="76" />
            <line x1="162" y1="70" x2="184" y2="92" />
            <line x1="205" y1="46" x2="232" y2="74" />
          </g>
          <text x="8" y="15" fontSize="8.8" fontWeight="700" fill="#fca5a5">GLIS：裂隙密集亮藍白／黃白螢光網絡</text>
          <text x="8" y="120" fontSize="8.2" fill="#93c5fd">翡翠 B 貨灌膠／祖母綠人工樹脂充填</text>
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 320 128" className="w-full h-28 bg-black block select-none">
        <rect width="320" height="128" fill="#090d16" />
        <polygon points="160,24 214,64 160,104 106,64" fill="none" stroke="#60a5fa" strokeWidth="1.4" strokeOpacity="0.72" />
        <polygon points="160,36 198,64 160,92 122,64" fill="none" stroke="#93c5fd" strokeWidth="1.1" strokeOpacity="0.58" />
        <polygon points="160,48 182,64 160,80 138,64" fill="none" stroke="#bfdbfe" strokeWidth="1" strokeOpacity="0.45" />
        <text x="8" y="15" fontSize="8.8" fontWeight="700" fill="#86efac">GLIS：天然八面體環紋／惰性，無異常長磷光</text>
        <text x="8" y="120" fontSize="8.2" fill="#9ca3af">無十字幾何分區、無白堊螢光、無注膠亮網</text>
      </svg>
    );
  }

  // === 2. EDXRF 元素能譜圖 (keV，含真實物理 Kα/Kβ 與 Lα/Lβ 伴峰) ===
  if (signalId.startsWith("edxrf_")) {
    let peaks: Array<{ pos: number; height: number; width: number; label?: string; alert?: boolean }> = [];
    let subtitle = "EDXRF (keV)";

    if (signalId === "edxrf_pb") {
      subtitle = "紅旗：檢出高鉛 Pb (Lα 10.55 / Lβ 12.61)";
      peaks = [
        { pos: 4.51, height: 18, width: 0.16, label: "Ti" },
        { pos: 5.41, height: 34, width: 0.16, label: "Cr" },
        { pos: 5.95, height: 6, width: 0.15 },
        { pos: 6.4, height: 22, width: 0.16, label: "Fe" },
        { pos: 10.55, height: 84, width: 0.2, label: "Pb Lα", alert: true },
        { pos: 12.61, height: 68, width: 0.2, label: "Pb Lβ", alert: true },
        { pos: 14.76, height: 18, width: 0.2 },
      ];
    } else if (signalId === "edxrf_low_fe_high_v") {
      subtitle = "變質型：低 Fe、高 V/Cr、合理 Ga";
      peaks = [
        { pos: 4.95, height: 56, width: 0.17, label: "V(高)" },
        { pos: 5.41, height: 80, width: 0.17, label: "Cr" },
        { pos: 5.95, height: 14, width: 0.15 },
        { pos: 6.4, height: 11, width: 0.17, label: "Fe(低)" },
        { pos: 9.25, height: 34, width: 0.18, label: "Ga(天然)" },
      ];
    } else if (signalId === "edxrf_high_fe") {
      subtitle = "含鐵型：中高 Fe (6.40/7.06) ＋ Cr";
      peaks = [
        { pos: 4.95, height: 10, width: 0.16, label: "V(低)" },
        { pos: 5.41, height: 52, width: 0.17, label: "Cr" },
        { pos: 6.4, height: 86, width: 0.18, label: "Fe Kα(高)" },
        { pos: 7.06, height: 16, width: 0.16 },
        { pos: 9.25, height: 26, width: 0.18, label: "Ga" },
      ];
    } else if (signalId === "edxrf_low_ga_syn") {
      subtitle = "火焰合成警訊：純 Cr、缺 Fe 與 Ga<10ppm";
      peaks = [
        { pos: 5.41, height: 84, width: 0.17, label: "Cr(純)" },
        { pos: 5.95, height: 14, width: 0.15 },
        { pos: 6.4, height: 2, width: 0.16, label: "Fe≈0", alert: true },
        { pos: 9.25, height: 2, width: 0.16, label: "無Ga!", alert: true },
      ];
    } else if (signalId === "edxrf_cu_mn") {
      subtitle = "帕拉伊巴：明確 Cu (8.04/8.90) ＋ Mn (5.90)";
      peaks = [
        { pos: 5.9, height: 64, width: 0.17, label: "Mn" },
        { pos: 6.49, height: 11, width: 0.16 },
        { pos: 8.04, height: 86, width: 0.18, label: "Cu Kα" },
        { pos: 8.9, height: 14, width: 0.16 },
        { pos: 10.84, height: 26, width: 0.18, label: "Bi" },
      ];
    } else if (signalId === "edxrf_no_cu_tourm") {
      subtitle = "無 Cu 銅（非帕拉伊巴／或高 Ca 磷灰石）";
      peaks = [
        { pos: 3.69, height: 58, width: 0.18, label: "Ca?" },
        { pos: 6.4, height: 74, width: 0.18, label: "Fe" },
        { pos: 7.06, height: 13, width: 0.16 },
        { pos: 8.04, height: 1, width: 0.16, label: "無Cu!", alert: true },
      ];
    } else if (signalId === "edxrf_pearl_saltwater") {
      subtitle = "海水珠：高 Sr (14.16)、無 Mn、無 Ag";
      peaks = [
        { pos: 3.69, height: 84, width: 0.18, label: "Ca" },
        { pos: 4.01, height: 14, width: 0.16 },
        { pos: 5.9, height: 2, width: 0.16, label: "Mn≈0" },
        { pos: 14.16, height: 70, width: 0.22, label: "Sr(高)" },
      ];
    } else if (signalId === "edxrf_pearl_fresh_ag") {
      subtitle = "紅旗：淡水高 Mn (5.90) 或銀鹽染黑 Ag";
      peaks = [
        { pos: 3.69, height: 78, width: 0.18, label: "Ca" },
        { pos: 5.9, height: 68, width: 0.18, label: "Mn(高!)", alert: true },
        { pos: 11.8, height: 56, width: 0.22, label: "Ag(染!)", alert: true },
      ];
    } else {
      subtitle = "合成助熔劑觸媒：Ni / Pt / Mo";
      peaks = [
        { pos: 7.47, height: 54, width: 0.18, label: "Ni", alert: true },
        { pos: 9.44, height: 74, width: 0.19, label: "Pt Lα", alert: true },
        { pos: 11.07, height: 48, width: 0.19, label: "Pt Lβ", alert: true },
        { pos: 13.8, height: 58, width: 0.22, label: "Mo", alert: true },
      ];
    }

    const maxKev = 15.5;
    const d = buildSpectrumPath(
      1.5,
      maxKev,
      peaks.map((p) => ({ pos: p.pos, height: p.height, width: p.width })),
      { baseline: 4, slope: 3 }
    );
    const stroke = severity === "redflag" ? "#b91c1c" : "#1e3a8a";
    const xOf = (v: number) => 24 + ((v - 1.5) / (maxKev - 1.5)) * 286;

    return (
      <svg viewBox="0 0 320 128" className="w-full h-28 bg-white block select-none">
        <rect x="24" y="16" width="286" height="90" fill="#ffffff" stroke="#111827" strokeWidth="1" />
        <path d={d} fill="none" stroke={stroke} strokeWidth="1.4" />
        {peaks
          .filter((p) => p.label)
          .map((p, i) => {
            const tx = Math.max(40, Math.min(292, xOf(p.pos)));
            return (
              <g key={i}>
                <line x1={xOf(p.pos)} y1="16" x2={xOf(p.pos)} y2="106" stroke={p.alert ? "#dc2626" : "#d1d5db"} strokeWidth="0.7" strokeDasharray="2 2" />
                <text x={tx} y="12" textAnchor="middle" fontSize="7.8" fontWeight="700" fill={p.alert ? "#b91c1c" : "#1f2937"}>
                  {p.label}
                </text>
              </g>
            );
          })}
        <text x="24" y="119" fontSize="8" fill="#4b5563" fontFamily="monospace">2 keV</text>
        <text x="167" y="119" textAnchor="middle" fontSize="8" fill="#374151" fontWeight="600">{subtitle}</text>
        <text x="310" y="119" textAnchor="end" fontSize="8" fill="#4b5563" fontFamily="monospace">15 keV</text>
      </svg>
    );
  }

  // === 3. UV-Vis-NIR 光譜 (嚴格區分 Abs 向上吸收 vs 珍珠漫反射 %R 向下谷) ===
  if (signalId.startsWith("uvvis_")) {
    let minNm = 350;
    let maxNm = 980;
    let inverted = false;
    let uvEdge: { cutoff: number; steepness: number; weight: number } | undefined = {
      cutoff: 365,
      steepness: 16,
      weight: 34,
    };
    let peaks: Array<{ pos: number; height: number; width: number; label?: string; alert?: boolean }> = [];
    let subtitle = "UV-Vis-NIR (Abs)";

    if (signalId === "uvvis_em_810_low") {
      subtitle = "哥倫比亞型：Cr 430/605/683，810 極低";
      peaks = [
        { pos: 430, height: 64, width: 32, label: "430 Cr" },
        { pos: 605, height: 60, width: 36, label: "605 Cr" },
        { pos: 683, height: 34, width: 4.5, label: "683" },
        { pos: 810, height: 7, width: 65, label: "810(極弱)" },
      ];
    } else if (signalId === "uvvis_em_810_high") {
      subtitle = "尚比亞／巴西型：強 810 nm Fe²⁺ 寬帶";
      peaks = [
        { pos: 430, height: 58, width: 32, label: "430" },
        { pos: 605, height: 56, width: 36, label: "605" },
        { pos: 683, height: 28, width: 4.5, label: "683" },
        { pos: 815, height: 78, width: 72, label: "810 Fe²⁺(強)" },
      ];
    } else if (signalId === "uvvis_jade_c_dye") {
      minNm = 380;
      maxNm = 780;
      uvEdge = { cutoff: 400, steepness: 14, weight: 32 };
      subtitle = "C 貨染色：630–670 平滑寬染帶（缺三銳線）";
      peaks = [
        { pos: 437, height: 22, width: 4.5, label: "437" },
        { pos: 650, height: 78, width: 38, label: "630-670 寬染帶!", alert: true },
      ];
    } else if (signalId === "uvvis_dia_irrad") {
      minNm = 380;
      maxNm = 780;
      uvEdge = { cutoff: 392, steepness: 12, weight: 38 };
      subtitle = "人工輻照退火：594 nm / 741 nm GR1";
      peaks = [
        { pos: 415, height: 32, width: 5, label: "415" },
        { pos: 594, height: 74, width: 4.5, label: "594退火!", alert: true },
        { pos: 741, height: 68, width: 5.5, label: "741 GR1!", alert: true },
      ];
    } else if (signalId === "uvvis_sp_880") {
      subtitle = "玄武岩藍寶：377/388/450 ＋ 強 880 nm 帶";
      peaks = [
        { pos: 377, height: 32, width: 5 },
        { pos: 388, height: 30, width: 5 },
        { pos: 450, height: 48, width: 7, label: "450 Fe" },
        { pos: 580, height: 56, width: 50, label: "580" },
        { pos: 880, height: 82, width: 62, label: "880 玄武岩!", alert: true },
      ];
    } else if (signalId === "uvvis_paraiba_cu") {
      subtitle = "帕拉伊巴：700 nm ＆ 900 nm Cu²⁺ 雙帶";
      peaks = [
        { pos: 520, height: 18, width: 28, label: "520 Mn" },
        { pos: 700, height: 74, width: 48, label: "700 Cu²⁺" },
        { pos: 900, height: 78, width: 54, label: "900 Cu²⁺" },
      ];
    } else if (signalId === "uvvis_paraiba_no_cu") {
      subtitle = "一般藍碧璽：僅 ~720 Fe²⁺，缺 900 Cu²⁺";
      peaks = [
        { pos: 415, height: 28, width: 22, label: "415 Fe" },
        { pos: 720, height: 72, width: 55, label: "720 Fe²⁺" },
        { pos: 900, height: 2, width: 35, label: "無900 Cu!", alert: true },
      ];
    } else if (signalId === "uvvis_ruby_low_fe") {
      minNm = 320;
      maxNm = 780;
      uvEdge = { cutoff: 332, steepness: 10, weight: 40 };
      subtitle = "低鐵紅寶（緬甸型）：405/555 Cr ＋ 694";
      peaks = [
        { pos: 405, height: 68, width: 28, label: "405 Cr" },
        { pos: 555, height: 74, width: 34, label: "555 Cr" },
        { pos: 694, height: 34, width: 3.5, label: "694" },
      ];
    } else if (signalId === "uvvis_ruby_high_fe") {
      minNm = 320;
      maxNm = 780;
      uvEdge = { cutoff: 342, steepness: 12, weight: 46 };
      subtitle = "含鐵紅寶（莫三比克）：377/388/450 Fe³⁺";
      peaks = [
        { pos: 377, height: 26, width: 5, label: "377/388" },
        { pos: 405, height: 64, width: 26 },
        { pos: 450, height: 36, width: 6, label: "450 Fe" },
        { pos: 555, height: 70, width: 34, label: "555 Cr" },
        { pos: 694, height: 28, width: 3.5, label: "694" },
      ];
    } else if (signalId === "uvvis_pearl_natural") {
      // 大溪地黑珠漫反射光譜：%R 向下凹谷（700 nm 為向下反射谷！）
      minNm = 350;
      maxNm = 800;
      inverted = true;
      uvEdge = { cutoff: 365, steepness: 16, weight: 28 };
      subtitle = "大溪地漫反射 (%R)：天然 700 nm 向下谷";
      peaks = [
        { pos: 405, height: 34, width: 22, label: "405谷" },
        { pos: 495, height: 26, width: 24, label: "495谷" },
        { pos: 700, height: 52, width: 22, label: "700(天然谷)" },
      ];
    } else if (signalId === "uvvis_pearl_dyed") {
      minNm = 350;
      maxNm = 800;
      inverted = true;
      uvEdge = { cutoff: 365, steepness: 16, weight: 24 };
      subtitle = "染色珍珠 (%R)：缺 700 谷＋異常染料寬谷";
      peaks = [
        { pos: 575, height: 56, width: 52, label: "染料異常寬谷!", alert: true },
        { pos: 700, height: 2, width: 16, label: "缺700!", alert: true },
      ];
    } else {
      // uvvis_natural_ok（依寶石分類繪製真實天然特徵）
      if (gemCategory === "jadeite") {
        minNm = 380;
        maxNm = 780;
        uvEdge = { cutoff: 402, steepness: 15, weight: 40 };
        subtitle = "天然翡翠：437 銳峰 ＋ 600 Cr 帶疊三銳線";
        peaks = [
          { pos: 437, height: 56, width: 4.5, label: "437 Fe³⁺" },
          { pos: 605, height: 48, width: 46 },
          { pos: 637, height: 14, width: 4.5, label: "637" },
          { pos: 655, height: 18, width: 4.5, label: "655" },
          { pos: 691, height: 36, width: 4, label: "691 Cr" },
        ];
      } else if (gemCategory === "diamond") {
        minNm = 380;
        maxNm = 780;
        uvEdge = { cutoff: 392, steepness: 12, weight: 32 };
        subtitle = "天然 Type Ia：415 N3 ＋ 452/478 Cape";
        peaks = [
          { pos: 415, height: 74, width: 5, label: "415 N3" },
          { pos: 452, height: 26, width: 7, label: "452" },
          { pos: 478, height: 34, width: 7, label: "478" },
        ];
      } else if (gemCategory === "sapphire") {
        subtitle = "變質藍寶：450 Fe ＋ 580 Fe-Ti（880 極低）";
        peaks = [
          { pos: 377, height: 26, width: 5 },
          { pos: 388, height: 24, width: 5 },
          { pos: 450, height: 44, width: 7, label: "450 Fe" },
          { pos: 580, height: 68, width: 52, label: "580 Fe-Ti" },
          { pos: 880, height: 5, width: 50, label: "880低" },
        ];
      } else {
        minNm = 350;
        maxNm = 780;
        subtitle = "天然典型致色光譜（Abs）";
        peaks = [
          { pos: 405, height: 62, width: 28, label: "405" },
          { pos: 555, height: 70, width: 34, label: "555" },
          { pos: 694, height: 30, width: 4, label: "694" },
        ];
      }
    }

    const realUv = REAL_UVVIS_SPECTRA[signalId];
    const effectiveMinNm = realUv ? realUv.minNm : minNm;
    const effectiveMaxNm = realUv ? realUv.maxNm : maxNm;
    const xOf = (v: number) => 24 + ((v - effectiveMinNm) / (effectiveMaxNm - effectiveMinNm)) * 286;
    const d = realUv
      ? realUv.points
          .map(([nm, yVal], i) => {
            const px = xOf(nm);
            const py = 16 + (1 - Math.max(2, Math.min(97, yVal)) / 100) * 90;
            return `${i === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`;
          })
          .join(" ")
      : buildSpectrumPath(
          minNm,
          maxNm,
          peaks.map((p) => ({ pos: p.pos, height: p.height, width: p.width })),
          { baseline: 8, invertedReflectance: inverted, uvEdge }
        );
    const stroke = severity === "redflag" ? "#b91c1c" : severity === "warn" ? "#b45309" : "#15803d";

    return (
      <svg viewBox="0 0 320 128" className="w-full h-28 bg-white block select-none">
        <rect x="24" y="16" width="286" height="90" fill="#ffffff" stroke="#111827" strokeWidth="1" />
        <path d={d} fill="none" stroke={stroke} strokeWidth="1.45" />
        {peaks
          .filter((p) => p.label && p.pos >= effectiveMinNm && p.pos <= effectiveMaxNm)
          .map((p, i) => {
            const tx = Math.max(40, Math.min(292, xOf(p.pos)));
            return (
              <g key={i}>
                <line x1={xOf(p.pos)} y1="16" x2={xOf(p.pos)} y2="106" stroke={p.alert ? "#dc2626" : "#d1d5db"} strokeWidth="0.7" strokeDasharray="2 2" />
                <text x={tx} y="12" textAnchor="middle" fontSize="7.8" fontWeight="700" fill={p.alert ? "#b91c1c" : "#1f2937"}>
                  {p.label}
                </text>
              </g>
            );
          })}
        <text x="24" y="119" fontSize="8" fill="#4b5563" fontFamily="monospace">{effectiveMinNm}nm</text>
        <text x="167" y="119" textAnchor="middle" fontSize="7.8" fill="#374151" fontWeight="600">{subtitle}</text>
        <text x="310" y="119" textAnchor="end" fontSize="8" fill="#4b5563" fontFamily="monospace">{effectiveMaxNm}nm</text>
        <text x="13" y="64" textAnchor="middle" fontSize="7.5" fill="#6b7280" transform="rotate(-90 13 64)">
          {inverted ? "%R" : "Abs"}
        </text>
      </svg>
    );
  }

  // === 4. 532nm / 785nm 拉曼與 PL 光譜 ===
  let minX = 200;
  let maxX = 1800;
  let unit = "cm⁻¹";
  let subtitle = "拉曼標準峰";
  let slope = 0;
  let peaks: Array<{ pos: number; height: number; width: number; label?: string; alert?: boolean }> = [];

  if (signalId === "raman_resin_1608") {
    subtitle = "785nm 裂隙：1608 / 1113 環氧尖峰！";
    peaks = [
      { pos: 686, height: 38, width: 14, label: "686主體" },
      { pos: 1113, height: 52, width: 14, label: "1113" },
      { pos: 1608, height: 86, width: 14, label: "1608 環氧!", alert: true },
    ];
  } else if (signalId === "raman_spinel_broad") {
    minX = 250;
    maxX = 850;
    subtitle = "532nm 尖晶：405 FWHM 明顯展寬 (>11)";
    peaks = [
      { pos: 408, height: 72, width: 28, label: "405展寬!(有燒/合成)", alert: true },
      { pos: 665, height: 30, width: 22, label: "665" },
      { pos: 767, height: 40, width: 24, label: "767位移", alert: true },
    ];
  } else if (signalId === "raman_dia_737_hpht") {
    minX = 550;
    maxX = 780;
    unit = "nm";
    subtitle = "532nm PL：637>>575 (HPHT) 或 737 SiV⁻ (CVD)";
    peaks = [
      { pos: 572.6, height: 52, width: 2.2, label: "572.6(鑽)" },
      { pos: 575, height: 18, width: 2.2 },
      { pos: 637, height: 82, width: 2.2, label: "637 NV⁻!", alert: true },
      { pos: 737, height: 86, width: 2.5, label: "737 SiV⁻!", alert: true },
    ];
  } else if (signalId === "raman_jade_simulant") {
    minX = 200;
    maxX = 1200;
    subtitle = "非硬玉 699（石英464 / 水沫子507 / 和田玉673）";
    peaks = [
      { pos: 464, height: 86, width: 12, label: "464石英!", alert: true },
      { pos: 507, height: 64, width: 12, label: "507水沫!", alert: true },
      { pos: 673, height: 70, width: 12, label: "673和田!", alert: true },
    ];
  } else if (signalId === "raman_alx_corundum_fake") {
    minX = 200;
    maxX = 1100;
    subtitle = "仿品：417/645 變色合成剛玉（非 935 金綠寶石）";
    peaks = [
      { pos: 417, height: 86, width: 12, label: "417剛玉!", alert: true },
      { pos: 645, height: 48, width: 12, label: "645!", alert: true },
      { pos: 935, height: 2, width: 12, label: "無935!", alert: true },
    ];
  } else if (signalId === "raman_coral_dyed") {
    minX = 400;
    maxX = 1700;
    slope = 68;
    subtitle = "染色珊瑚：強烈螢光斜坡、缺 1130/1520 雙峰";
    peaks = [
      { pos: 1086, height: 24, width: 14, label: "1086" },
      { pos: 1520, height: 1, width: 14, label: "缺1520!", alert: true },
    ];
  } else {
    // raman_natural_ok（依寶石精準繪製 RRUFF 標準峰位）
    if (gemCategory === "diamond") {
      subtitle = "天然鑽石：1332 cm⁻¹ 主峰（無 789/967 莫桑石）";
      peaks = [{ pos: 1332, height: 88, width: 12, label: "1332 鑽石" }];
    } else if (gemCategory === "jadeite") {
      minX = 200;
      maxX = 1200;
      subtitle = "天然硬玉：375 / 699 / 1039 cm⁻¹";
      peaks = [
        { pos: 375, height: 44, width: 12, label: "375" },
        { pos: 699, height: 88, width: 12, label: "699 硬玉" },
        { pos: 1039, height: 48, width: 14, label: "1039" },
      ];
    } else if (gemCategory === "spinel") {
      minX = 250;
      maxX = 850;
      subtitle = "天然無燒尖晶：405 cm⁻¹ 極尖銳 (FWHM < 9)";
      peaks = [
        { pos: 405, height: 88, width: 5.5, label: "405 尖銳(無燒)" },
        { pos: 665, height: 32, width: 8, label: "665" },
        { pos: 765, height: 38, width: 8, label: "765" },
      ];
    } else if (gemCategory === "emerald") {
      subtitle = "天然綠柱石：686 / 1069 cm⁻¹（裂隙無 1608）";
      peaks = [
        { pos: 398, height: 34, width: 14, label: "398" },
        { pos: 686, height: 86, width: 14, label: "686 綠柱石" },
        { pos: 1069, height: 74, width: 14, label: "1069" },
        { pos: 1608, height: 1, width: 12, label: "無1608" },
      ];
    } else if (gemCategory === "tourmaline") {
      minX = 150;
      maxX = 1250;
      subtitle = "電氣石（碧璽）：225 / 375 / 705 / 1060（非963磷灰石）";
      peaks = [
        { pos: 225, height: 76, width: 16, label: "225" },
        { pos: 375, height: 68, width: 18, label: "375" },
        { pos: 705, height: 58, width: 18, label: "705" },
        { pos: 1060, height: 46, width: 20, label: "1060" },
      ];
    } else if (gemCategory === "alexandrite") {
      minX = 300;
      maxX = 1200;
      subtitle = "金綠寶石主峰：935 cm⁻¹（＋ 680.4 nm PL）";
      peaks = [
        { pos: 495, height: 36, width: 12, label: "495" },
        { pos: 710, height: 28, width: 12, label: "710" },
        { pos: 935, height: 88, width: 12, label: "935 金綠寶石" },
      ];
    } else if (gemCategory === "pearl") {
      minX = 400;
      maxX = 1700;
      subtitle = "天然文石 1085 ＋ 天然多烯色素 1130/1520";
      peaks = [
        { pos: 705, height: 30, width: 12, label: "705" },
        { pos: 1085, height: 86, width: 12, label: "1085文石" },
        { pos: 1130, height: 44, width: 12, label: "1130" },
        { pos: 1520, height: 58, width: 14, label: "1520" },
      ];
    } else {
      minX = 200;
      maxX = 1000;
      subtitle = "天然剛玉本體：417 / 645 / 750 cm⁻¹";
      peaks = [
        { pos: 378, height: 28, width: 10 },
        { pos: 417, height: 88, width: 10, label: "417 剛玉" },
        { pos: 645, height: 52, width: 12, label: "645" },
        { pos: 750, height: 36, width: 12, label: "750" },
      ];
    }
  }

  const d = buildSpectrumPath(
    minX,
    maxX,
    peaks.map((p) => ({ pos: p.pos, height: p.height, width: p.width })),
    { baseline: 5, slope }
  );
  const stroke = severity === "redflag" ? "#b91c1c" : "#15803d";
  const xOf = (v: number) => 24 + ((v - minX) / (maxX - minX)) * 286;

  return (
    <svg viewBox="0 0 320 128" className="w-full h-28 bg-white block select-none">
      <rect x="24" y="16" width="286" height="90" fill="#ffffff" stroke="#111827" strokeWidth="1" />
      <path d={d} fill="none" stroke={stroke} strokeWidth="1.45" />
      {peaks
        .filter((p) => p.label)
        .map((p, i) => {
          const tx = Math.max(40, Math.min(292, xOf(p.pos)));
          return (
            <g key={i}>
              <line x1={xOf(p.pos)} y1="16" x2={xOf(p.pos)} y2="106" stroke={p.alert ? "#dc2626" : "#d1d5db"} strokeWidth="0.7" strokeDasharray="2 2" />
              <text x={tx} y="12" textAnchor="middle" fontSize="7.8" fontWeight="700" fill={p.alert ? "#b91c1c" : "#1f2937"}>
                {p.label}
              </text>
            </g>
          );
        })}
      <text x="24" y="119" fontSize="8" fill="#4b5563" fontFamily="monospace">{minX}{unit}</text>
      <text x="167" y="119" textAnchor="middle" fontSize="7.8" fill="#374151" fontWeight="600">{subtitle}</text>
      <text x="310" y="119" textAnchor="end" fontSize="8" fill="#4b5563" fontFamily="monospace">{maxX}{unit}</text>
    </svg>
  );
}

/**
 * 可直接點選的「可能結果 ＋ 實機標準圖譜」卡片：
 * 鑑定師比對儀器螢幕長得最像哪張圖譜，直接點擊整張卡片即可勾選／取消！
 */
export function SignalSpectrumCard({
  signal,
  gemCategory,
  active,
  onToggle,
}: SignalSpectrumCardProps) {
  const ftirMap = useMemo(
    () => (signal.instrument === "FTIR" ? resolveFtirMapping(signal.id, gemCategory) : null),
    [signal.id, signal.instrument, gemCategory]
  );

  const plEntry = useMemo(
    () => PL_SPECTRUM_BY_SIGNAL[signal.id] || null,
    [signal.id]
  );

  const realMeasuredBadge = useMemo(() => {
    if (ftirMap) {
      const m = getMeasuredFtirMeta(ftirMap.code, ftirMap.yMode);
      if (m) return { label: `Caltech實測·${m.sampleId}`, url: m.rawFileUrl, title: m.specimenNote };
    }
    const uv = REAL_UVVIS_SPECTRA[signal.id];
    if (uv) return { label: `${uv.lab}·${uv.sampleId}`, url: uv.rawFileUrl, title: uv.specimenNote };
    return null;
  }, [ftirMap, signal.id]);

  const activeBorder =
    signal.severity === "redflag"
      ? "var(--danger)"
      : signal.severity === "warn"
      ? "var(--warn)"
      : "var(--success)";

  const activeBg =
    signal.severity === "redflag"
      ? "var(--danger-bg)"
      : signal.severity === "warn"
      ? "var(--warn-bg)"
      : "var(--success-bg)";

  const badgeText =
    signal.severity === "redflag"
      ? "紅旗異常"
      : signal.severity === "warn"
      ? "處理／待複檢"
      : "通過／天然";

  return (
    <motion.div
      role="button"
      tabIndex={0}
      whileTap={{ scale: 0.985 }}
      transition={PILL_SPRING}
      onClick={onToggle}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onToggle();
        }
      }}
      className="border transition-colors cursor-pointer flex flex-col overflow-hidden text-left group"
      style={{
        borderColor: active ? activeBorder : "var(--border-strong)",
        boxShadow: active ? `inset 0 0 0 1px ${activeBorder}` : "none",
        background: active ? activeBg : "var(--surface)",
      }}
    >
      {/* 卡片頂部：可能結果名稱 ＋ 32px 大勾選燈號 */}
      <div className="px-3.5 py-3 flex items-start justify-between gap-3 border-b" style={{ borderColor: "var(--border)" }}>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`codex-badge !text-[11px] !py-0.5 ${
                signal.severity === "redflag"
                  ? "codex-badge-danger"
                  : signal.severity === "warn"
                  ? "codex-badge-warn"
                  : "codex-badge-success"
              }`}
            >
              {badgeText}
            </span>
            {ftirMap && (
              <Link
                href={`/ftir?code=${encodeURIComponent(ftirMap.code)}`}
                onClick={(e) => e.stopPropagation()}
                className="text-xs font-mono underline inline-flex items-center gap-1 px-1 py-0.5"
                style={{ color: "var(--muted)" }}
                title="開啟全尺寸互動圖譜"
              >
                {ftirMap.code} <ExternalLink className="w-3 h-3" />
              </Link>
            )}
            {plEntry && (
              <Link
                href="/codex#pl-atlas"
                onClick={(e) => e.stopPropagation()}
                className="codex-badge codex-badge-info !text-[11px] !py-0.5 !px-2 font-mono inline-flex items-center gap-1 hover:opacity-80"
                title={`檢視完整 PL 光譜說明（${plEntry.authoritySource}）`}
              >
                {plEntry.code} · {plEntry.laserNm} <ExternalLink className="w-3 h-3" />
              </Link>
            )}
            {realMeasuredBadge && (
              <a
                href={realMeasuredBadge.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                title={realMeasuredBadge.title}
                className="codex-badge codex-badge-success !text-[11px] !py-0.5 !px-2 inline-flex items-center gap-1 hover:opacity-80"
              >
                {realMeasuredBadge.label} <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
          <div className="font-extrabold text-sm sm:text-[15px] leading-snug">{signal.label}</div>
          <div className="text-xs sm:text-[13px] leading-snug" style={{ color: "var(--muted)" }}>
            {signal.shortDesc}
          </div>
        </div>

        <div
          className="w-8 h-8 shrink-0 border-2 rounded-sm flex items-center justify-center mt-0.5 transition-colors"
          style={{
            borderColor: active ? activeBorder : "var(--border-strong)",
            background: active ? activeBorder : "var(--surface)",
            color: "#ffffff",
          }}
        >
          <AnimatePresence mode="wait" initial={false}>
            {active && (
              <motion.span
                key="checked"
                initial={{ scale: 0.35, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.35, opacity: 0 }}
                transition={PILL_SPRING}
                className="inline-flex items-center justify-center"
              >
                <Check className="w-5 h-5" strokeWidth={2.8} />
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* 卡片下方：標準實機風格圖譜（整張可直接點選） */}
      <div className="p-1.5 bg-white">
        {ftirMap ? (
          <MiniFtirSvg
            code={ftirMap.code}
            minW={ftirMap.minW}
            maxW={ftirMap.maxW}
            yMode={ftirMap.yMode}
            severity={signal.severity}
            highlightLabels={ftirMap.highlightLabels}
          />
        ) : plEntry ? (
          <MiniPlSvg entry={plEntry} severity={signal.severity} />
        ) : (
          <MiniOtherInstrumentSvg
            signalId={signal.id}
            gemCategory={gemCategory}
            severity={signal.severity}
          />
        )}
      </div>
    </motion.div>
  );
}
