"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Camera, ExternalLink, Search, ZoomIn, X } from "lucide-react";
import { INCLUSION_ATLAS } from "@/data/inclusions";
import { InclusionVisualCard } from "@/components/InclusionVisualCard";
import { withBasePath } from "@/lib/asset-path";
import type { LotusSampleItem } from "@/lib/lotus-vision-matcher";

const STATUS_BADGE: Record<string, string> = {
  natural_unheated: "codex-badge-success",
  origin_marker: "codex-badge-info",
  heated: "codex-badge-warn",
  heated_flux: "codex-badge-warn",
  oil_resin: "codex-badge-warn",
  irradiated: "codex-badge-warn",
  filled_treated: "codex-badge-danger",
  lead_glass: "codex-badge-danger",
  diffused: "codex-badge-danger",
  dyed_coated: "codex-badge-danger",
  synthetic: "codex-badge-danger",
};

export default function InclusionsPage() {
  const [mode, setMode] = useState<"lotus_real" | "quick_guide">("lotus_real");
  const [lotusList, setLotusList] = useState<LotusSampleItem[]>([]);
  const [loadingLotus, setLoadingLotus] = useState(true);
  const [gemFilter, setGemFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [labFilter, setLabFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [pageSize, setPageSize] = useState(36);
  const [lightbox, setLightbox] = useState<LotusSampleItem | null>(null);

  useEffect(() => {
    let active = true;
    fetch(withBasePath("/data/lotus-catalog.json"))
      .then((r) => (r.ok ? r.json() : []))
      .then((data: LotusSampleItem[]) => {
        if (active) {
          setLotusList(Array.isArray(data) ? data : []);
          setLoadingLotus(false);
        }
      })
      .catch(() => {
        if (active) setLoadingLotus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredLotus = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lotusList.filter((item) => {
      if (gemFilter !== "all" && item.gemCategory !== gemFilter) return false;
      if (statusFilter !== "all" && item.statusTag !== statusFilter) return false;
      if (labFilter !== "all" && (item.sourceLab || "Lotus Hyperion") !== labFilter) return false;
      if (q) {
        const hay = `${item.id} ${item.sourceLab || ""} ${item.gemZh} ${item.gemRaw} ${item.originZh} ${item.origin} ${item.statusZh} ${item.enhancement} ${item.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [lotusList, gemFilter, statusFilter, labFilter, query]);

  const filteredGuide = useMemo(() => {
    const q = query.trim().toLowerCase();
    return INCLUSION_ATLAS.filter((item) => {
      if (gemFilter !== "all" && item.gemCategory !== gemFilter) return false;
      if (q) {
        const hay = `${item.gemName} ${item.title} ${item.origin} ${item.visualFeatures} ${item.diagnosticMeaning}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [gemFilter, query]);

  return (
    <div className="space-y-5">
      <section className="codex-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="codex-badge codex-badge-success">
                六大權威實驗室真實原圖庫（{lotusList.length || 2466} 張）
              </span>
              <span className="codex-badge">Lotus ＋ AIGS ＋ SSEF ＋ GGTL ＋ AGL ＋ Gem-A 直連溯源</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold">
              權威顯微包裹體實拍原圖庫（產地／無燒／處理／合成）
            </h1>
            <p className="text-sm mt-1" style={{ color: "var(--muted)" }}>
              直接瀏覽並搜尋全庫 {lotusList.length || 2466} 張 Lotus Hyperion、AIGS、SSEF、GGTL、AGL 與 Gem-A 真實顯微實拍圖，亦可前往「拍照自動比對」以升級版 DINOv2-with-Registers 自動曝光校正深度比對。
            </p>
          </div>
          <Link href="/analyze?tab=inclusion" className="codex-btn-primary text-xs">
            <Camera className="w-3.5 h-3.5" />
            <span>上傳實拍照片自動比對（免 Key）</span>
          </Link>
        </div>

        {/* 切換：真實實拍庫 vs 24 組快速重點整理 */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setMode("lotus_real")}
            className={mode === "lotus_real" ? "codex-btn-primary text-xs" : "codex-btn-outline text-xs"}
          >
            六大實驗室真實實拍庫（{lotusList.length} 張）
          </button>
          <button
            type="button"
            onClick={() => setMode("quick_guide")}
            className={mode === "quick_guide" ? "codex-btn-primary text-xs" : "codex-btn-outline text-xs"}
          >
            24 組常見處理／產地重點速查表（含鑽石／翡翠）
          </button>
        </div>

        {/* 篩選列 */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <select
            value={gemFilter}
            onChange={(e) => {
              setGemFilter(e.target.value);
              setPageSize(36);
            }}
            className="codex-select text-sm"
          >
            <option value="all">全部寶石</option>
            <option value="ruby">紅寶石 Ruby</option>
            <option value="sapphire">藍寶石 Sapphire</option>
            <option value="spinel">尖晶石 Spinel</option>
            <option value="emerald">祖母綠 Emerald</option>
            <option value="diamond">鑽石 Diamond</option>
            <option value="jadeite">翡翠 Jadeite / Fei Cui</option>
            <option value="nephrite">和田玉 / 軟玉 Nephrite</option>
            <option value="garnet">石榴石 / 翠榴石 Garnet</option>
            <option value="tourmaline">帕拉伊巴 / 碧璽</option>
            <option value="alexandrite">亞歷山大 / 金綠寶石</option>
            <option value="quartz">水晶 / 石英</option>
            <option value="pearl">珍珠 Pearl</option>
            <option value="other_colored">其他彩寶（橄欖石等）</option>
          </select>

          {mode === "lotus_real" ? (
            <>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPageSize(36);
                }}
                className="codex-select text-sm"
              >
                <option value="all">全部處理狀態</option>
                <option value="natural_unheated">天然無處理（無燒）</option>
                <option value="heated">熱處理（有燒）</option>
                <option value="heated_flux">高溫助熔劑癒合加熱</option>
                <option value="diffused">熱擴散處理（Be/Ti）</option>
                <option value="lead_glass">鉛玻璃／玻璃裂隙充填</option>
                <option value="oil_resin">裂隙注油／注膠充填</option>
                <option value="dyed_coated">染色／覆膜</option>
                <option value="synthetic">合成／人造／拼合</option>
              </select>
              <select
                value={labFilter}
                onChange={(e) => {
                  setLabFilter(e.target.value);
                  setPageSize(36);
                }}
                className="codex-select text-sm"
              >
                <option value="all">全部權威實驗室</option>
                <option value="Lotus Hyperion">Lotus Hyperion</option>
                <option value="AIGS">AIGS（曼谷）</option>
                <option value="SSEF">SSEF（瑞士）</option>
                <option value="GGTL">GGTL（瑞士/列支敦斯登）</option>
                <option value="AGL">AGL（美國）</option>
                <option value="Gem-A">Gem-A（英國）</option>
              </select>
            </>
          ) : (
            <div className="codex-panel px-3 py-2 text-xs flex items-center sm:col-span-2" style={{ color: "var(--muted)" }}>
              共 {filteredGuide.length} 組重點條目
            </div>
          )}

          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--muted)" }} />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPageSize(36);
              }}
              placeholder="搜尋編號、產地或特徵（如 LGI、Mogok、Kashmir、silk、glass、needle）..."
              className="codex-input !pl-9 text-sm"
            />
          </div>
        </div>
      </section>

      {mode === "lotus_real" && (
        <>
          <div className="text-xs font-semibold px-1" style={{ color: "var(--muted)" }}>
            {loadingLotus
              ? "載入 Lotus Hyperion 真實樣本目錄中..."
              : `符合條件：共 ${filteredLotus.length} 張真實顯微實拍圖（目前顯示前 ${Math.min(pageSize, filteredLotus.length)} 張）`}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredLotus.slice(0, pageSize).map((item) => (
              <article key={item.id} className="codex-card overflow-hidden flex flex-col">
                <button
                  type="button"
                  onClick={() => setLightbox(item)}
                  className="w-full h-48 bg-black overflow-hidden relative cursor-pointer block"
                  title="點擊檢視高清原圖"
                >
                  <img
                    src={item.thumbUrl}
                    alt={`${item.id} ${item.gemRaw}`}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  <span className="absolute top-2 left-2 bg-black/75 text-white font-mono text-[11px] font-bold px-2 py-0.5">
                    {item.id}
                  </span>
                  <span className="absolute top-2 right-2 bg-black/75 text-white text-[10px] font-bold px-1.5 py-0.5">
                    {item.sourceLab || "Lotus Hyperion"}
                  </span>
                  <span className="absolute bottom-2 right-2 bg-black/75 text-white text-[10px] px-1.5 py-0.5 inline-flex items-center gap-0.5">
                    <ZoomIn className="w-3 h-3" /> 高清原圖
                  </span>
                </button>

                <div className="p-3.5 space-y-2 flex-1 flex flex-col text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="codex-badge font-bold">{item.gemZh}</span>
                    <span className={`codex-badge ${STATUS_BADGE[item.statusTag] || ""}`}>
                      {item.statusZh}
                    </span>
                  </div>
                  <div className="font-bold text-sm">
                    產地：{item.originZh}
                    {item.origin && item.origin !== "Unspecified" && (
                      <span className="font-normal text-xs ml-1" style={{ color: "var(--muted)" }}>
                        ({item.origin})
                      </span>
                    )}
                  </div>
                  <p className="leading-relaxed flex-1 line-clamp-4" style={{ color: "var(--text-soft)" }}>
                    {item.description}
                  </p>
                  <div className="pt-2 border-t flex items-center justify-between gap-2 text-[11px]" style={{ borderColor: "var(--border)", color: "var(--muted)" }}>
                    <span className="truncate">{item.lighting || item.photographer}</span>
                    <a
                      href={item.pageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold underline inline-flex items-center gap-0.5 shrink-0"
                    >
                      官網單顆頁 <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {filteredLotus.length > pageSize && (
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => setPageSize((n) => n + 36)}
                className="codex-btn-outline text-sm"
              >
                載入更多真實實拍原圖（尚餘 {filteredLotus.length - pageSize} 張）
              </button>
            </div>
          )}
        </>
      )}

      {mode === "quick_guide" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredGuide.map((inc) => (
            <article key={inc.id} className="codex-card p-5 space-y-3 flex flex-col">
              <InclusionVisualCard inclusionId={inc.id} title={inc.title} />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="codex-badge font-bold">{inc.gemName}</span>
                  <span className={`codex-badge ${STATUS_BADGE[inc.statusTag] || ""}`}>
                    {inc.statusLabel}
                  </span>
                </div>
                <span className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
                  {inc.origin}
                </span>
              </div>
              <h2 className="text-base font-bold leading-snug">{inc.title}</h2>
              <p className="text-sm flex-1" style={{ color: "var(--text-soft)" }}>
                {inc.visualFeatures}
              </p>
              <div className="codex-panel p-2.5 text-xs">
                <strong>儀器交叉複核：</strong> {inc.ramanConfirm}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* 高清原圖燈箱 */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <div className="codex-card max-w-4xl w-full p-4 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-sm">
                {lightbox.id} · {lightbox.gemZh} · {lightbox.originZh} · {lightbox.statusZh}
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={lightbox.pageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="codex-btn-primary !py-1 !px-2.5 text-xs"
                >
                  開啟 {lightbox.sourceLab || "Lotus"} 官網原頁 <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button type="button" onClick={() => setLightbox(null)} className="codex-btn-outline !py-1 !px-2 text-xs">
                  <X className="w-4 h-4" /> 關閉
                </button>
              </div>
            </div>
            <div className="bg-black max-h-[65vh] flex items-center justify-center overflow-hidden">
              <img src={lightbox.fullUrl} alt={lightbox.id} className="max-w-full max-h-[65vh] object-contain" />
            </div>
            <div className="codex-panel p-3 text-xs space-y-1">
              <div><strong>處理標註：</strong>{lightbox.enhancement} ｜ <strong>照明：</strong>{lightbox.lighting} ｜ <strong>FOV：</strong>{lightbox.fov}</div>
              <div><strong>說明：</strong>{lightbox.description}</div>
              <div><strong>攝影：</strong>{lightbox.photographer}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
