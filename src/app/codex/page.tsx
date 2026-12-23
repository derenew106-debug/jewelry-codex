"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Camera,
  ShieldCheck,
  Microscope,
  AlertTriangle,
  ExternalLink,
  Search,
  ArrowRight,
  Compass,
} from "lucide-react";
import { GEM_MONOGRAPHS } from "@/data/monographs";
import { ALL_FTIR_SPECTRA } from "@/data/ftir-all";
import { PL_SPECTRA_CATALOG } from "@/data/pl-spectra";
import { REAL_FTIR_SPECTRA, REAL_UVVIS_SPECTRA } from "@/data/real-spectra-measured";
import { ANTI_OVERSIGHT_SOPS } from "@/data/sops";
import { MiniPlSvg } from "@/components/SignalSpectrumCard";
import type { GemCategoryId } from "@/types/codex";

export default function CodexMonographsPage() {
  const [selectedId, setSelectedId] = useState<GemCategoryId>("diamond");
  const [search, setSearch] = useState("");
  const [plFilter, setPlFilter] = useState<string>("all");

  const filteredPl = useMemo(() => {
    if (plFilter === "all") return PL_SPECTRA_CATALOG;
    return PL_SPECTRA_CATALOG.filter((p) => p.gemCategory === plFilter);
  }, [plFilter]);

  const filteredGems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return GEM_MONOGRAPHS;
    return GEM_MONOGRAPHS.filter(
      (g) =>
        g.nameZh.toLowerCase().includes(q) ||
        g.nameEn.toLowerCase().includes(q) ||
        g.summary.toLowerCase().includes(q) ||
        g.highRiskTraps.some((t) => t.toLowerCase().includes(q))
    );
  }, [search]);

  const activeGem =
    GEM_MONOGRAPHS.find((g) => g.id === selectedId) || GEM_MONOGRAPHS[0];

  const relatedFtir = useMemo(() => {
    if (activeGem.id === "ruby" || activeGem.id === "sapphire") {
      return ALL_FTIR_SPECTRA.filter(
        (s) => s.gemCategory === "ruby" || s.gemCategory === "sapphire"
      );
    }
    return ALL_FTIR_SPECTRA.filter((s) => s.gemCategory === activeGem.id);
  }, [activeGem.id]);

  return (
    <div className="space-y-6">
      <section className="codex-card p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold tracking-[0.18em] uppercase" style={{ color: "var(--muted)" }}>
              GEMOLOGICAL IDENTIFICATION CODEX · AUTHORIZED LABS ONLY
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              珠寶鑑定師 6 大精密儀器專論手冊
            </h1>
            <p className="text-sm sm:text-base max-w-3xl" style={{ color: "var(--text-soft)" }}>
              嚴格收錄 GIA、GRS、SSEF、Lotus、Gübelin、AGL、AIGS、Gem-A 與 Caltech / RRUFF 認證標準。對應貴實驗室{" "}
              <strong>FTIR 6000–1000 cm⁻¹（穿透＋反射）</strong>、<strong>532nm／785nm 雙拉曼</strong>、
              <strong>EDXRF</strong>、<strong>GLIS</strong>、<strong>UV-Vis-NIR</strong> 與六大實驗室多張實拍顯微包裹體深度比對。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/" className="codex-btn-primary">
              <Compass className="w-4 h-4" />
              <span>手機破關鑑定模式</span>
            </Link>
            <Link href="/checklist" className="codex-btn-outline">
              <ShieldCheck className="w-4 h-4" />
              <span>全表 SOP 檢核</span>
            </Link>
            <Link href="/analyze?tab=inclusion" className="codex-btn-outline">
              <Camera className="w-4 h-4" />
              <span>包裹體拍照判讀</span>
            </Link>
            <a href="#pl-atlas" className="codex-btn-outline">
              <Activity className="w-4 h-4" />
              <span>PL 光致發光圖庫 ({PL_SPECTRA_CATALOG.length})</span>
            </a>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t" style={{ borderColor: "var(--border)" }}>
          <div className="codex-panel p-3">
            <div className="text-xs font-semibold" style={{ color: "var(--muted)" }}>FTIR ＋ UV-Vis 參考圖庫</div>
            <div className="text-2xl font-bold mt-0.5">{ALL_FTIR_SPECTRA.length} 張</div>
            <div className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
              含 {Object.keys(REAL_FTIR_SPECTRA).length} 組 FTIR ＋ {Object.keys(REAL_UVVIS_SPECTRA).length} 組 UV-Vis Caltech 實測原檔
            </div>
          </div>
          <div className="codex-panel p-3">
            <div className="text-xs font-semibold" style={{ color: "var(--muted)" }}>精密儀器涵蓋</div>
            <div className="text-2xl font-bold mt-0.5">6 大系統</div>
            <div className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>FTIR · 532/785 · XRF · GLIS · UV-Vis</div>
          </div>
          <div className="codex-panel p-3">
            <div className="text-xs font-semibold" style={{ color: "var(--muted)" }}>強制防漏排查 SOP</div>
            <div className="text-2xl font-bold mt-0.5">{ANTI_OVERSIGHT_SOPS.length} 套</div>
            <div className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>未全檢或紅旗即鎖定不可放行</div>
          </div>
          <div className="codex-panel p-3">
            <div className="text-xs font-semibold" style={{ color: "var(--muted)" }}>權威來源白名單</div>
            <div className="text-2xl font-bold mt-0.5">9 機構／庫</div>
            <div className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>GIA · GRS · SSEF · Lotus · Gübelin · AGL · AIGS</div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <aside className="lg:col-span-4 codex-card p-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--muted)" }} />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜尋品項、處理法（如 HPHT、B貨、帕拉伊巴）..."
              className="codex-input !pl-9 text-sm"
            />
          </div>

          <div className="divide-y border" style={{ borderColor: "var(--border)" }}>
            {filteredGems.map((gem) => {
              const active = gem.id === activeGem.id;
              return (
                <button
                  key={gem.id}
                  type="button"
                  onClick={() => setSelectedId(gem.id)}
                  className="w-full text-left px-3.5 py-3 transition-colors flex items-center justify-between gap-2"
                  style={{
                    background: active ? "var(--primary-bg)" : "var(--surface)",
                    color: active ? "var(--primary-text)" : "var(--text)",
                    borderColor: "var(--border)",
                  }}
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[15px] truncate">{gem.nameZh}</div>
                    <div
                      className="text-xs truncate mt-0.5"
                      style={{ color: active ? "rgba(255,255,255,0.72)" : "var(--muted)" }}
                    >
                      {gem.nameEn}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 shrink-0 opacity-65" />
                </button>
              );
            })}
          </div>
        </aside>

        <section className="lg:col-span-8 space-y-4">
          <div className="codex-card p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4" style={{ borderColor: "var(--border)" }}>
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                  {activeGem.nameEn}
                </div>
                <h2 className="text-2xl font-bold mt-0.5">{activeGem.nameZh}</h2>
                <div className="flex flex-wrap gap-2 mt-2 text-xs">
                  <span className="codex-badge">化學式：{activeGem.mineralFormula}</span>
                  <span className="codex-badge">折射率 RI：{activeGem.riRange}</span>
                  <span className="codex-badge">比重 SG：{activeGem.sgRange}</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/?sop=${activeGem.sopId}`}
                  className="codex-btn-primary text-xs"
                >
                  <Compass className="w-4 h-4" />
                  <span>開始破關排查</span>
                </Link>
                <Link
                  href={`/ftir?gem=${activeGem.id}`}
                  className="codex-btn-outline text-xs"
                >
                  <Activity className="w-4 h-4" />
                  <span>看相關 FTIR（{relatedFtir.length} 張）</span>
                </Link>
              </div>
            </div>

            <p className="text-[15px] leading-relaxed" style={{ color: "var(--text-soft)" }}>
              {activeGem.summary}
            </p>

            <div
              className="p-4 border space-y-2"
              style={{
                background: "var(--danger-bg)",
                borderColor: "var(--danger-border)",
              }}
            >
              <div className="flex items-center gap-2 font-bold text-sm" style={{ color: "var(--danger)" }}>
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>高危陷阱與強制排查提醒（切勿漏檢）</span>
              </div>
              <ul className="list-disc pl-5 space-y-1.5 text-sm leading-relaxed" style={{ color: "var(--text)" }}>
                {activeGem.highRiskTraps.map((trap, i) => (
                  <li key={i}>{trap}</li>
                ))}
              </ul>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
              <div className="codex-panel p-4 space-y-1.5 md:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-[15px]">1. FTIR 紅外光譜（6000–1000 cm⁻¹ 穿透 ＋ 反射）</h3>
                  <Link href={`/ftir?gem=${activeGem.id}`} className="text-xs font-semibold underline">
                    開啟互動圖譜 →
                  </Link>
                </div>
                <p className="text-sm leading-relaxed" style={{ color: "var(--text-soft)" }}>
                  {activeGem.instruments.ftirSummary}
                </p>
              </div>

              <div className="codex-panel p-4 space-y-1.5">
                <h3 className="font-bold text-[15px]">2. 532nm 綠光拉曼 / PL 光致發光</h3>
                <div className="text-sm space-y-1.5" style={{ color: "var(--text-soft)" }}>
                  <p><strong style={{ color: "var(--text)" }}>主拉曼峰：</strong>{activeGem.instruments.raman532.mainPeaks}</p>
                  <p><strong style={{ color: "var(--text)" }}>PL 關鍵特徵：</strong>{activeGem.instruments.raman532.plFeatures}</p>
                  <p className="text-xs pt-1" style={{ color: "var(--muted)" }}>{activeGem.instruments.raman532.notes}</p>
                </div>
              </div>

              <div className="codex-panel p-4 space-y-1.5">
                <h3 className="font-bold text-[15px]">3. 785nm 紅光拉曼</h3>
                <div className="text-sm space-y-1.5" style={{ color: "var(--text-soft)" }}>
                  <p><strong style={{ color: "var(--text)" }}>主拉曼峰：</strong>{activeGem.instruments.raman785.mainPeaks}</p>
                  <p><strong style={{ color: "var(--text)" }}>實戰優勢：</strong>{activeGem.instruments.raman785.advantage}</p>
                  <p className="text-xs pt-1" style={{ color: "var(--muted)" }}>{activeGem.instruments.raman785.notes}</p>
                </div>
              </div>

              <div className="codex-panel p-4 space-y-1.5">
                <h3 className="font-bold text-[15px]">4. EDXRF 化學成分分析</h3>
                <div className="text-sm space-y-1.5" style={{ color: "var(--text-soft)" }}>
                  <p><strong style={{ color: "var(--text)" }}>主量元素：</strong>{activeGem.instruments.edxrf.majorElements}</p>
                  <p><strong style={{ color: "var(--text)" }}>微量／處理指標：</strong>{activeGem.instruments.edxrf.traceMarkers}</p>
                  <p><strong style={{ color: "var(--text)" }}>產地線索：</strong>{activeGem.instruments.edxrf.originClues}</p>
                </div>
              </div>

              <div className="codex-panel p-4 space-y-1.5">
                <h3 className="font-bold text-[15px]">5. GLIS 螢光與磷光成像</h3>
                <div className="text-sm space-y-1.5" style={{ color: "var(--text-soft)" }}>
                  <p><strong style={{ color: "var(--text)" }}>螢光反應：</strong>{activeGem.instruments.glis.fluorescence}</p>
                  <p><strong style={{ color: "var(--text)" }}>磷光時間：</strong>{activeGem.instruments.glis.phosphorescence}</p>
                  <p><strong style={{ color: "var(--text)" }}>生長紋理：</strong>{activeGem.instruments.glis.growthPattern}</p>
                </div>
              </div>

              <div className="codex-panel p-4 space-y-1.5 md:col-span-2">
                <h3 className="font-bold text-[15px]">6. UV-Vis-NIR 紫外-可見-近紅外光譜</h3>
                <div className="text-sm grid grid-cols-1 md:grid-cols-3 gap-3" style={{ color: "var(--text-soft)" }}>
                  <p><strong style={{ color: "var(--text)" }}>致色機制：</strong>{activeGem.instruments.uvVisNir.chromophores}</p>
                  <p><strong style={{ color: "var(--text)" }}>關鍵吸收峰 (nm)：</strong>{activeGem.instruments.uvVisNir.keyBandsNm}</p>
                  <p><strong style={{ color: "var(--text)" }}>處理與產地線索：</strong>{activeGem.instruments.uvVisNir.treatmentClues}</p>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t flex flex-wrap items-center justify-between gap-2" style={{ borderColor: "var(--border)" }}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold" style={{ color: "var(--muted)" }}>認證權威出處：</span>
                {activeGem.references.map((ref, idx) => (
                  <a
                    key={idx}
                    href={ref.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="codex-badge hover:underline"
                  >
                    <span>[{ref.lab}] {ref.title}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <Link href="/inclusions" className="text-xs font-semibold inline-flex items-center gap-1 underline">
                  <Microscope className="w-3.5 h-3.5" /> 顯微圖鑑
                </Link>
                <Link href="/reference-lab" className="text-xs font-semibold underline">
                  本單位標樣庫 →
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* ==================== 權威 PL（光致發光）光譜圖庫專區（延吉店 532/405/785nm） ==================== */}
      <section id="pl-atlas" className="codex-card p-4 sm:p-6 space-y-4 scroll-mt-16">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="codex-badge codex-badge-info !text-[11px]">
                延吉店專屬 · 532nm / 405nm / 785nm 雷射激發
              </span>
              <span className="codex-badge !text-[11px]">
                GIA G&amp;G · SSEF · Lotus · GRS · Gübelin 認證峰位
              </span>
            </div>
            <h2 className="text-lg sm:text-2xl font-bold">
              PL（Photoluminescence 光致發光）權威標準圖譜庫（共 {PL_SPECTRA_CATALOG.length} 組）
            </h2>
            <p className="text-xs sm:text-sm" style={{ color: "var(--text-soft)" }}>
              收錄鑽石（CVD 737nm SiV⁻ / 596/597、HPHT 改色 637≫575 / 503.2 H3、HPHT 合成 Ni 883/884、輻照 741 GR1）、尖晶石（685.5 無燒 vs 687.5 有燒展寬）、紅寶（692.8/694.2）、祖母綠（680.6/683.6）、亞歷山大（678.5/680.4）與翡翠（691.5/694）實戰光致發光光譜。
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "all", label: `全部 (${PL_SPECTRA_CATALOG.length})` },
            { id: "diamond", label: "鑽石 (CVD / HPHT / 輻照)" },
            { id: "spinel", label: "尖晶石 (無燒 vs 有燒)" },
            { id: "ruby", label: "紅寶石" },
            { id: "emerald", label: "祖母綠" },
            { id: "alexandrite", label: "亞歷山大石" },
            { id: "jadeite", label: "翡翠" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPlFilter(tab.id)}
              className={
                plFilter === tab.id
                  ? "codex-btn-primary !py-1.5 !px-3 text-xs"
                  : "codex-btn-outline !py-1.5 !px-3 text-xs"
              }
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredPl.map((item) => {
            const severity =
              item.nature === "synthetic" || item.nature === "treated" ? "redflag" : "pass";
            const badgeCls =
              item.nature === "synthetic"
                ? "codex-badge-danger"
                : item.nature === "treated"
                ? "codex-badge-warn"
                : "codex-badge-success";
            return (
              <article
                key={item.code}
                className="border p-3.5 space-y-2.5 flex flex-col justify-between"
                style={{ background: "var(--surface)", borderColor: "var(--border-strong)" }}
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-bold text-xs codex-badge">{item.code}</span>
                      <span className="codex-badge codex-badge-info !text-[10.5px] font-mono">
                        激發 {item.laserNm}
                      </span>
                      <span className={`codex-badge ${badgeCls} !text-[10.5px]`}>
                        {item.treatmentLabel}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-bold" style={{ color: "var(--muted)" }}>
                      {item.gemName}
                    </div>
                    <h3 className="font-bold text-sm sm:text-[15px] leading-snug mt-0.5">
                      {item.title}
                    </h3>
                  </div>

                  <div className="border bg-white p-1" style={{ borderColor: "var(--border)" }}>
                    <MiniPlSvg entry={item} severity={severity} tall />
                  </div>

                  <div className="codex-panel p-2.5 text-xs space-y-1">
                    <div>
                      <strong>關鍵零聲子峰 (nm)：</strong>
                      <span style={{ color: "var(--text-soft)" }}>{item.keyLinesSummary}</span>
                    </div>
                    <div>
                      <strong>判讀重點：</strong>
                      <span style={{ color: "var(--text-soft)" }}>{item.interpretation}</span>
                    </div>
                    <div style={{ color: "var(--muted)" }}>
                      <strong>實機提醒：</strong>
                      {item.tempNote}
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t flex items-center justify-between gap-2 text-[11px]" style={{ borderColor: "var(--border)", color: "var(--muted)" }}>
                  <span>出處：{item.authoritySource}</span>
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline inline-flex items-center gap-0.5 font-semibold shrink-0"
                  >
                    文獻來源 <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
