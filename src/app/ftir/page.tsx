"use client";

import React, { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { Search, AlertTriangle, ExternalLink, Layers, Sparkles, LayoutGrid, Maximize2 } from "lucide-react";
import {
  ALL_FTIR_SPECTRA,
  FTIR_QUAD_PRESETS,
  GEM_CATEGORY_LABELS,
  matchByWavenumbers,
} from "@/data/ftir-all";
import { REAL_FTIR_SPECTRA } from "@/data/real-spectra-measured";
import { FtirChartViewer } from "@/components/FtirChartViewer";
import { codexDb } from "@/lib/db";
import type { FtirMode, GemCategoryId, NatureTag } from "@/types/codex";

const NATURE_META: Record<NatureTag, { label: string; badgeClass: string }> = {
  natural: { label: "天然", badgeClass: "codex-badge-success" },
  treated: { label: "經過處理", badgeClass: "codex-badge-warn" },
  synthetic: { label: "合成", badgeClass: "codex-badge-danger" },
  simulant: { label: "仿品", badgeClass: "codex-badge-info" },
};

const MODE_LABELS: Record<FtirMode, string> = {
  transmission: "穿透",
  reflection: "反射 / DRIFTS",
  both: "穿透 + 反射",
};

function FtirLibraryInner() {
  const searchParams = useSearchParams();
  const initialGem = (searchParams.get("gem") as GemCategoryId | null) || "all";
  const initialCode = searchParams.get("code") || "DIA-T05";

  const [gemFilter, setGemFilter] = useState<string>(initialGem);
  const [modeFilter, setModeFilter] = useState<string>("all");
  const [natureFilter, setNatureFilter] = useState<string>("all");
  const [onlyMeasured, setOnlyMeasured] = useState<boolean>(false);
  const [keyword, setKeyword] = useState<string>("");
  const [peakQuery, setPeakQuery] = useState<string>("");

  const [selectedCode, setSelectedCode] = useState<string>(initialCode);
  const [compareCode, setCompareCode] = useState<string>("");
  const [selectedRefId, setSelectedRefId] = useState<string>("");
  const [viewMode, setViewMode] = useState<"single" | "quad">("single");
  const [quadPresetId, setQuadPresetId] = useState<string>("jadeite-quad");

  const labRefs = useLiveQuery(
    () =>
      codexDb.references
        .filter((r) => Boolean(r.curvePoints && r.curvePoints.length > 2))
        .toArray(),
    []
  );

  // 波數反查結果
  const peakMatches = useMemo(() => {
    if (!peakQuery.trim()) return null;
    return matchByWavenumbers(peakQuery, ALL_FTIR_SPECTRA, 25);
  }, [peakQuery]);

  const queriedWavenumbers = useMemo(
    () =>
      (peakQuery.match(/\d{3,4}/g) || [])
        .map(Number)
        .filter((n) => n >= 400 && n <= 6500),
    [peakQuery]
  );

  const filteredList = useMemo(() => {
    const base = peakMatches
      ? peakMatches.map((m) => m.entry)
      : ALL_FTIR_SPECTRA;

    const q = keyword.trim().toLowerCase();
    return base.filter((item) => {
      if (gemFilter !== "all") {
        if (gemFilter === "ruby" || gemFilter === "sapphire") {
          if (item.gemCategory !== "ruby" && item.gemCategory !== "sapphire") return false;
        } else if (item.gemCategory !== gemFilter) {
          return false;
        }
      }
      if (modeFilter !== "all") {
        if (modeFilter === "transmission" && item.mode === "reflection") return false;
        if (modeFilter === "reflection" && item.mode === "transmission") return false;
      }
      if (natureFilter !== "all" && item.nature !== natureFilter) return false;
      if (onlyMeasured && !REAL_FTIR_SPECTRA[item.code]) return false;
      if (q) {
        const hay = `${item.code} ${item.gemName} ${item.title} ${item.treatmentLabel} ${item.interpretation} ${item.keyWavenumbers.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [peakMatches, gemFilter, modeFilter, natureFilter, onlyMeasured, keyword]);

  const activeEntry =
    ALL_FTIR_SPECTRA.find((s) => s.code === selectedCode) ||
    filteredList[0] ||
    ALL_FTIR_SPECTRA[0];

  const compareEntry = compareCode
    ? ALL_FTIR_SPECTRA.find((s) => s.code === compareCode) || null
    : null;

  const activeLabCurve = useMemo(() => {
    if (!selectedRefId || !labRefs) return null;
    const found = labRefs.find((r) => String(r.id) === selectedRefId);
    if (!found || !found.curvePoints) return null;
    return {
      label: `${found.sampleCode} (${found.gemName})`,
      points: found.curvePoints,
    };
  }, [selectedRefId, labRefs]);

  return (
    <div className="space-y-5">
      {/* 頂部篩選與波數反查列 */}
      <section className="codex-card p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold">
              FTIR 紅外光譜權威對照中心（共 {ALL_FTIR_SPECTRA.length} 張｜穿透 ＋ 反射）
            </h1>
            <p className="text-sm mt-0.5" style={{ color: "var(--muted)" }}>
              預設對齊 <strong>6000 → 1000 cm⁻¹</strong>，支援雙曲線疊加、本單位實測標樣疊圖與手機翻拍透明校準
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyMeasured((v) => !v)}
              className={onlyMeasured ? "codex-btn-primary text-xs sm:text-sm" : "codex-btn-outline text-xs sm:text-sm"}
              title="篩選具備 Caltech 實驗室原始實測數據之光譜"
            >
              <span>Caltech 實測原檔（{Object.keys(REAL_FTIR_SPECTRA).length}）</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode(viewMode === "quad" ? "single" : "quad")}
              className={viewMode === "quad" ? "codex-btn-primary text-xs sm:text-sm" : "codex-btn-outline text-xs sm:text-sm"}
            >
              <LayoutGrid className="w-4 h-4" />
              <span>{viewMode === "quad" ? "返回 98 張單圖深研" : "四宮格實機並排對照"}</span>
            </button>
            <Link href="/codex#pl-atlas" className="codex-btn-outline text-xs sm:text-sm">
              <span>PL 光致發光圖庫 (11) →</span>
            </Link>
            <Link href="/analyze" className="codex-btn-primary text-xs">
              <Sparkles className="w-3.5 h-3.5" />
              <span>翻拍／儀器檔自動比對（免 Key）</span>
            </Link>
          </div>
        </div>

        {/* 波數反查引擎 */}
        <div className="codex-panel p-3 flex flex-col sm:flex-row gap-2 sm:items-center">
          <div className="text-xs font-bold shrink-0">波數反查（±25 cm⁻¹）：</div>
          <input
            type="text"
            value={peakQuery}
            onChange={(e) => setPeakQuery(e.target.value)}
            placeholder="輸入儀器測到的波數，例：3309 3232  或  3055 4060  或  3543  或  4935 5165"
            className="codex-input flex-1 text-sm"
          />
          <div className="flex flex-wrap gap-1.5">
            {["3309 3232", "3055 4060", "3040 1608", "4935 5165", "3595", "2163 4150"].map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => setPeakQuery(ex)}
                className="codex-btn-outline !py-1 !px-2 text-xs font-mono"
              >
                {ex}
              </button>
            ))}
            {peakQuery && (
              <button
                type="button"
                onClick={() => setPeakQuery("")}
                className="codex-btn-outline !py-1 !px-2 text-xs"
              >
                清除
              </button>
            )}
          </div>
        </div>

        {/* 分類下拉篩選 */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <select
            value={gemFilter}
            onChange={(e) => setGemFilter(e.target.value)}
            className="codex-select text-sm"
          >
            <option value="all">全部寶石品項（{ALL_FTIR_SPECTRA.length}）</option>
            {(Object.keys(GEM_CATEGORY_LABELS) as GemCategoryId[]).map((k) => (
              <option key={k} value={k}>
                {GEM_CATEGORY_LABELS[k]}
              </option>
            ))}
          </select>

          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value)}
            className="codex-select text-sm"
          >
            <option value="all">全部模式（穿透 ＋ 反射）</option>
            <option value="transmission">僅看穿透（Transmission）</option>
            <option value="reflection">僅看反射 / DRIFTS</option>
          </select>

          <select
            value={natureFilter}
            onChange={(e) => setNatureFilter(e.target.value)}
            className="codex-select text-sm"
          >
            <option value="all">天然 ＋ 處理 ＋ 合成 ＋ 仿品</option>
            <option value="natural">僅看天然（含無燒／無油／A貨）</option>
            <option value="treated">僅看經過處理（HPHT/燒/膠/油/B貨/覆膜）</option>
            <option value="synthetic">僅看實驗室合成</option>
            <option value="simulant">僅看常見仿品</option>
          </select>

          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--muted)" }} />
            <input
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="關鍵字／編號篩選..."
              className="codex-input !pl-9 text-sm"
            />
          </div>
        </div>
      </section>

      {/* 四宮格並排對照模式（還原實驗室四圖同時檢視） */}
      {viewMode === "quad" ? (
        <section className="space-y-4">
          <div className="codex-card p-4 flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold mr-1">切換經典四宮格對照組：</span>
            {FTIR_QUAD_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setQuadPresetId(preset.id)}
                className={
                  quadPresetId === preset.id
                    ? "codex-btn-primary !py-1.5 !px-3 text-xs"
                    : "codex-btn-outline !py-1.5 !px-3 text-xs"
                }
              >
                {preset.label}
              </button>
            ))}
          </div>

          {(() => {
            const preset =
              FTIR_QUAD_PRESETS.find((p) => p.id === quadPresetId) || FTIR_QUAD_PRESETS[0];
            const quadColors = ["#1e293b", "#9333ea", "#b91c1c", "#7e22ce"];
            return (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {preset.codes.map((code, idx) => {
                  const item = ALL_FTIR_SPECTRA.find((s) => s.code === code);
                  if (!item) return null;
                  const nm = NATURE_META[item.nature];
                  return (
                    <div key={code} className="codex-card p-4 space-y-2.5">
                      <FtirChartViewer
                        primary={item}
                        compact
                        forcedRange={preset.ranges[idx]}
                        forcedYMode={preset.yModes[idx]}
                        strokeColor={quadColors[idx]}
                      />
                      <div className="flex items-start justify-between gap-2 pt-1">
                        <div>
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <span className="font-mono font-bold text-xs">{item.code}</span>
                            <span className={`codex-badge !text-[11px] !py-0 ${nm.badgeClass}`}>{nm.label}</span>
                            <span className="text-xs font-mono" style={{ color: "var(--muted)" }}>
                              {preset.ranges[idx][0]}–{preset.ranges[idx][1]} cm⁻¹
                            </span>
                          </div>
                          <div className="font-bold text-[15px]">{item.title}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCode(item.code);
                            setViewMode("single");
                          }}
                          className="codex-btn-outline !py-1 !px-2 text-xs shrink-0"
                        >
                          <Maximize2 className="w-3 h-3" /> 放大疊圖
                        </button>
                      </div>
                      <p className="text-xs leading-relaxed" style={{ color: "var(--text-soft)" }}>
                        {item.interpretation}
                      </p>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </section>
      ) : (
      /* 主體雙欄：左圖譜列表（98 張），右互動光譜檢視器與判讀卡 */
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* 左欄：可捲動清單 */}
        <aside className="lg:col-span-4 codex-card overflow-hidden">
          <div
            className="px-3.5 py-2.5 border-b text-xs font-bold flex items-center justify-between"
            style={{ background: "var(--surface-2)", borderColor: "var(--border)" }}
          >
            <span>符合條件：{filteredList.length} 張圖譜</span>
            {peakMatches && <span className="codex-badge codex-badge-warn">已依波數相符度排序</span>}
          </div>

          <div className="max-h-[680px] overflow-y-auto divide-y" style={{ borderColor: "var(--border)" }}>
            {filteredList.length === 0 && (
              <div className="p-6 text-center text-sm" style={{ color: "var(--muted)" }}>
                找不到符合條件的 FTIR 圖譜，請調整篩選或波數條件。
              </div>
            )}
            {filteredList.map((item) => {
              const active = item.code === activeEntry.code;
              const nm = NATURE_META[item.nature];
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setSelectedCode(item.code)}
                  className="w-full text-left p-3 transition-colors space-y-1.5"
                  style={{
                    background: active ? "var(--surface-2)" : "var(--surface)",
                    borderLeft: active ? "3px solid var(--text)" : "3px solid transparent",
                  }}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-mono font-bold text-xs inline-flex items-center gap-1">
                      {item.code}
                      {REAL_FTIR_SPECTRA[item.code] && (
                        <span className="codex-badge codex-badge-success !text-[9px] !py-0 !px-1">實測</span>
                      )}
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="codex-badge !text-[11px] !py-0">{MODE_LABELS[item.mode]}</span>
                      <span className={`codex-badge !text-[11px] !py-0 ${nm.badgeClass}`}>{nm.label}</span>
                    </div>
                  </div>
                  <div className="font-bold text-sm leading-snug">{item.title}</div>
                  <div className="text-xs font-mono truncate" style={{ color: "var(--muted)" }}>
                    特徵峰：{item.keyWavenumbers.join(" / ")} cm⁻¹
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* 右欄：互動式 FTIR 畫布 + 詳細判讀 */}
        <section className="lg:col-span-8 space-y-4">
          <div className="codex-card p-4 sm:p-5 space-y-4">
            {/* 標題與對照曲線選擇 */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                  <span className="font-mono font-bold text-sm px-2 py-0.5 border" style={{ borderColor: "var(--text)" }}>
                    {activeEntry.code}
                  </span>
                  <span className="codex-badge">{activeEntry.gemName}</span>
                  <span className="codex-badge">{MODE_LABELS[activeEntry.mode]}</span>
                  <span className={`codex-badge ${NATURE_META[activeEntry.nature].badgeClass}`}>
                    {activeEntry.treatmentLabel}
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-bold">{activeEntry.title}</h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5" style={{ color: "var(--muted)" }} />
                  <select
                    value={compareCode}
                    onChange={(e) => setCompareCode(e.target.value)}
                    className="codex-select !py-1.5 text-xs !w-auto max-w-[220px]"
                    title="疊加第二條標準曲線同屏對比"
                  >
                    <option value="">＋ 疊加對照曲線（例如 A貨 vs B貨）</option>
                    {ALL_FTIR_SPECTRA.filter((s) => s.code !== activeEntry.code).map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} · {s.title.slice(0, 26)}
                      </option>
                    ))}
                  </select>
                </div>

                {labRefs && labRefs.length > 0 && (
                  <select
                    value={selectedRefId}
                    onChange={(e) => setSelectedRefId(e.target.value)}
                    className="codex-select !py-1.5 text-xs !w-auto max-w-[210px]"
                  >
                    <option value="">＋ 疊加本單位實測標樣</option>
                    {labRefs.map((r) => (
                      <option key={r.id} value={String(r.id)}>
                        {r.sampleCode} · {r.gemName}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* 核心互動 SVG 光譜圖 */}
            <FtirChartViewer
              primary={activeEntry}
              compareEntry={compareEntry}
              customCurve={activeLabCurve}
              highlightWavenumbers={queriedWavenumbers}
            />

            {/* 特徵波數表 */}
            {activeEntry.peaks.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-bold" style={{ color: "var(--muted)" }}>
                  關鍵特徵波數明細（紅框為核心診斷峰）
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeEntry.peaks.map((p, idx) => (
                    <span
                      key={idx}
                      className={`codex-badge font-mono ${p.diagnostic ? "codex-badge-danger" : ""}`}
                    >
                      {p.pos} cm⁻¹ · {p.label}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* 專業判讀說明 */}
            <div className="codex-panel p-4 space-y-1.5">
              <div className="text-xs font-bold" style={{ color: "var(--muted)" }}>鑑定判讀要點</div>
              <p className="text-sm sm:text-[15px] leading-relaxed">{activeEntry.interpretation}</p>
            </div>

            {/* 強制防漏警示 */}
            <div
              className="p-4 border space-y-1.5"
              style={{
                background: "var(--warn-bg)",
                borderColor: "var(--warn-border)",
              }}
            >
              <div className="flex items-center gap-1.5 text-sm font-bold" style={{ color: "var(--warn)" }}>
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>必查防漏提醒（切勿單憑此圖即放行）</span>
              </div>
              <p className="text-sm leading-relaxed" style={{ color: "var(--text)" }}>
                {activeEntry.antiOversightWarning}
              </p>
            </div>

            {/* 權威出處與快捷連結 */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-xs" style={{ borderColor: "var(--border)" }}>
              <a
                href={activeEntry.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold underline"
              >
                <span>權威文獻依據：{activeEntry.authoritySource}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <Link href="/checklist" className="font-semibold underline">
                前往強制防漏排查 SOP →
              </Link>
            </div>
          </div>
        </section>
      </div>
      )}
    </div>
  );
}

export default function FtirPage() {
  return (
    <Suspense fallback={<div className="codex-card p-6 text-sm">載入 FTIR 圖譜庫中...</div>}>
      <FtirLibraryInner />
    </Suspense>
  );
}
