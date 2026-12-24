"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Camera,
  Columns2,
  Eye,
  RotateCcw,
  Sparkles,
  Upload,
  X,
  ZoomIn,
  BookOpen,
} from "lucide-react";
import { withBasePath } from "@/lib/asset-path";
import type { FtirMode, GemCategoryId, NatureTag } from "@/types/codex";

export interface FtirBookPhotoEntry {
  code: string;
  bookNo: number;
  page: number;
  chapterNo: number;
  chapter: string;
  chapterShort: string;
  section: string;
  gemName: string;
  color: string;
  shape: string;
  nature: NatureTag;
  treatmentLabel: string;
  gemCategory: GemCategoryId;
  mode: FtirMode;
  hasReflection: boolean;
  reflectionRange: string;
  reflectionPeaks: number[];
  reflectionSummary: string;
  hasTransmission: boolean;
  transmissionRange: string;
  transmissionPeaks: number[];
  transmissionSummary: string;
  allPeaks: number[];
  gemParams: string;
  photoPath: string;
  sourceFile: string;
  sourceBook: string;
}

const NATURE_META: Record<NatureTag, { label: string; badgeClass: string }> = {
  natural: { label: "天然", badgeClass: "codex-badge-success" },
  treated: { label: "優化處理", badgeClass: "codex-badge-warn" },
  synthetic: { label: "人工合成", badgeClass: "codex-badge-danger" },
  simulant: { label: "仿製品", badgeClass: "codex-badge-info" },
};

const CHAPTER_TABS = [
  { no: 0, label: "全部 (190)" },
  { no: 2, label: "常見寶石" },
  { no: 3, label: "稀有寶石" },
  { no: 4, label: "處理寶石" },
  { no: 5, label: "人工合成/仿鑽" },
  { no: 6, label: "常見玉石" },
  { no: 7, label: "處理玉石/仿品" },
  { no: 8, label: "有機寶石" },
  { no: 9, label: "處理有機/仿品" },
];

interface FtirRealAtlasPanelProps {
  entries: FtirBookPhotoEntry[];
  loading: boolean;
  gemFilter: string;
  modeFilter: string;
  natureFilter: string;
  keyword: string;
  queriedWavenumbers: number[];
  initialBookNo?: number | null;
}

export function FtirRealAtlasPanel({
  entries,
  loading,
  gemFilter,
  modeFilter,
  natureFilter,
  keyword,
  queriedWavenumbers,
  initialBookNo,
}: FtirRealAtlasPanelProps) {
  const [chapterNo, setChapterNo] = useState<number>(0);
  const [selectedBookNo, setSelectedBookNo] = useState<number>(initialBookNo || 1);
  const [compareBookNo, setCompareBookNo] = useState<number | null>(null);
  const [userLivePhoto, setUserLivePhoto] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ title: string; src: string; subtitle?: string } | null>(null);
  const [lightboxZoom, setLightboxZoom] = useState<number>(100);

  const camInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 各章節筆數統計（套用非章節的篩選前先給原總數）
  const chapterCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const e of entries) {
      map.set(e.chapterNo, (map.get(e.chapterNo) || 0) + 1);
    }
    return map;
  }, [entries]);

  // 篩選＋波數反查排序（±25 cm⁻¹）
  const filteredWithScore = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const out: Array<{ entry: FtirBookPhotoEntry; hitPeaks: number[]; score: number }> = [];

    for (const item of entries) {
      if (chapterNo !== 0 && item.chapterNo !== chapterNo) continue;
      if (gemFilter !== "all") {
        if (gemFilter === "ruby" || gemFilter === "sapphire") {
          if (item.gemCategory !== "ruby" && item.gemCategory !== "sapphire") continue;
        } else if (item.gemCategory !== gemFilter) {
          continue;
        }
      }
      if (modeFilter === "transmission" && !item.hasTransmission) continue;
      if (modeFilter === "reflection" && !item.hasReflection) continue;
      if (natureFilter !== "all" && item.nature !== natureFilter) continue;
      if (q) {
        const hay = `${item.code} #${item.bookNo} ${item.section} ${item.chapter} ${item.gemName} ${item.color} ${item.treatmentLabel} ${item.reflectionSummary} ${item.transmissionSummary} ${item.gemParams} ${item.allPeaks.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }

      if (queriedWavenumbers.length > 0) {
        const hitPeaks: number[] = [];
        let distPenalty = 0;
        for (const target of queriedWavenumbers) {
          let bestDiff = 9999;
          let bestPeak = -1;
          for (const p of item.allPeaks) {
            const d = Math.abs(p - target);
            if (d <= 25 && d < bestDiff) {
              bestDiff = d;
              bestPeak = p;
            }
          }
          if (bestPeak > 0) {
            hitPeaks.push(bestPeak);
            distPenalty += bestDiff;
          }
        }
        if (hitPeaks.length === 0) continue;
        const score = hitPeaks.length * 100 - distPenalty / Math.max(1, hitPeaks.length);
        out.push({ entry: item, hitPeaks, score });
      } else {
        out.push({ entry: item, hitPeaks: [], score: 0 });
      }
    }

    if (queriedWavenumbers.length > 0) {
      out.sort((a, b) => b.score - a.score || a.entry.bookNo - b.entry.bookNo);
    }
    return out;
  }, [entries, chapterNo, gemFilter, modeFilter, natureFilter, keyword, queriedWavenumbers]);

  const activeObj = useMemo(() => {
    const found = filteredWithScore.find((x) => x.entry.bookNo === selectedBookNo);
    if (found) return found;
    return filteredWithScore[0] || null;
  }, [filteredWithScore, selectedBookNo]);

  const compareEntry = useMemo(() => {
    if (!compareBookNo) return null;
    return entries.find((e) => e.bookNo === compareBookNo) || null;
  }, [entries, compareBookNo]);

  const handleUserPhotoUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setUserLivePhoto(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  if (loading) {
    return (
      <div className="codex-card p-8 text-center text-sm" style={{ color: "var(--muted)" }}>
        載入 190 筆實拍 FTIR 圖譜索引中...
      </div>
    );
  }

  const active = activeObj?.entry || null;

  return (
    <section className="space-y-4">
      {/* 頂部章節快選膠囊列 ＋ 實機拍照肉眼並排按鈕 */}
      <div className="codex-card p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 shrink-0" />
            <div>
              <div className="font-bold text-sm sm:text-base">
                《寶玉石紅外光譜實例分析》實拍原圖庫（共 {entries.length} 筆｜反射 ＋ 透射）
              </div>
              <div className="text-xs" style={{ color: "var(--muted)" }}>
                每筆皆附實物／顯微照、實測紅外反射＆透射光譜原圖、波數歸屬與物性參數；已自動連動上方波數反查與品項篩選
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={camInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                handleUserPhotoUpload(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                handleUserPhotoUpload(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => camInputRef.current?.click()}
              className="codex-btn-primary text-xs sm:text-sm"
            >
              <Camera className="w-4 h-4" />
              <span>拍實機螢幕同框對比</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="codex-btn-outline text-xs sm:text-sm"
            >
              <Upload className="w-4 h-4" />
              <span>傳照片對比</span>
            </button>
            {userLivePhoto && (
              <button
                type="button"
                onClick={() => setUserLivePhoto(null)}
                className="codex-btn-outline text-xs sm:text-sm"
                style={{ color: "var(--danger)" }}
              >
                <X className="w-4 h-4" /> 移除實拍圖
              </button>
            )}
          </div>
        </div>

        {/* 8 大章節快選膠囊 */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {CHAPTER_TABS.map((tab) => {
            const isActive = chapterNo === tab.no;
            const cnt = tab.no === 0 ? entries.length : chapterCounts.get(tab.no) || 0;
            return (
              <button
                key={tab.no}
                type="button"
                onClick={() => setChapterNo(tab.no)}
                className={
                  isActive
                    ? "codex-btn-primary !min-h-[40px] !py-1.5 !px-3 text-xs sm:text-sm shrink-0"
                    : "codex-btn-outline !min-h-[40px] !py-1.5 !px-3 text-xs sm:text-sm shrink-0"
                }
              >
                {tab.no === 0 ? `全部 (${cnt})` : `${tab.no}. ${tab.label} (${cnt})`}
              </button>
            );
          })}
        </div>
      </div>

      {/* 主體雙欄：左 190 筆檢索清單、右原圖檢視＋並排對照 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* 左欄：清單 */}
        <aside className="lg:col-span-4 codex-card overflow-hidden">
          <div
            className="px-3.5 py-2.5 border-b text-xs font-bold flex items-center justify-between gap-2"
            style={{ background: "var(--surface-2)", borderColor: "var(--border)" }}
          >
            <span>符合條件：{filteredWithScore.length} 筆實拍圖譜</span>
            {queriedWavenumbers.length > 0 && (
              <span className="codex-badge codex-badge-warn !text-[11px]">依波數命中排序</span>
            )}
          </div>

          <div className="max-h-[720px] overflow-y-auto divide-y" style={{ borderColor: "var(--border)" }}>
            {filteredWithScore.length === 0 && (
              <div className="p-6 text-center text-sm" style={{ color: "var(--muted)" }}>
                找不到符合條件的實拍圖譜，請調整章節、品項或波數條件。
              </div>
            )}

            {filteredWithScore.map(({ entry: item, hitPeaks }) => {
              const isSelected = active?.bookNo === item.bookNo;
              const isCompare = compareBookNo === item.bookNo;
              const nm = NATURE_META[item.nature];
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setSelectedBookNo(item.bookNo)}
                  className="w-full text-left p-3 transition-colors space-y-1.5 cursor-pointer"
                  style={{
                    background: isSelected ? "var(--surface-2)" : "var(--surface)",
                    borderLeft: isSelected ? "4px solid var(--text)" : "4px solid transparent",
                  }}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-mono font-bold text-xs inline-flex items-center gap-1.5">
                      <span>{item.code}</span>
                      <span style={{ color: "var(--muted)" }}>p.{item.page}</span>
                      {isCompare && (
                        <span className="codex-badge codex-badge-info !text-[10px] !py-0 !px-1">對照中</span>
                      )}
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="codex-badge !text-[10.5px] !py-0">
                        {item.hasReflection && item.hasTransmission
                          ? "反＋透"
                          : item.hasTransmission
                          ? "透射"
                          : "反射"}
                      </span>
                      <span className={`codex-badge !text-[10.5px] !py-0 ${nm.badgeClass}`}>{nm.label}</span>
                    </div>
                  </div>
                  <div className="font-bold text-sm sm:text-[15px] leading-snug">
                    {item.section} {item.gemName}
                    {item.color ? (
                      <span className="font-normal text-xs ml-1.5" style={{ color: "var(--muted)" }}>
                        ({item.color})
                      </span>
                    ) : null}
                  </div>
                  <div className="text-xs font-mono truncate" style={{ color: "var(--muted)" }}>
                    {hitPeaks.length > 0 ? (
                      <span style={{ color: "var(--danger)", fontWeight: 700 }}>
                        命中波數：{hitPeaks.join(" / ")} cm⁻¹
                      </span>
                    ) : item.allPeaks.length > 0 ? (
                      `主峰：${item.allPeaks.slice(0, 7).join(" / ")} cm⁻¹`
                    ) : (
                      "未見典型尖峰"
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* 右欄：詳情與高解析實拍原圖（含雙圖並排對比） */}
        <div className="lg:col-span-8 space-y-4">
          {!active ? (
            <div className="codex-card p-8 text-center text-sm" style={{ color: "var(--muted)" }}>
              請從左側清單選擇一筆實拍圖譜檢視。
            </div>
          ) : (
            <div className="codex-card p-4 sm:p-5 space-y-4">
              {/* 頂部資訊列 ＋ 選擇第二張對照圖 */}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-bold text-sm px-2 py-0.5 border" style={{ borderColor: "var(--text)" }}>
                      {active.code}
                    </span>
                    <span className="codex-badge">{active.chapterShort}</span>
                    <span className={`codex-badge ${NATURE_META[active.nature].badgeClass}`}>
                      {active.treatmentLabel}
                    </span>
                    <span className="text-xs font-mono" style={{ color: "var(--muted)" }}>
                      原書第 {active.page} 頁 · 編號 {active.bookNo}
                    </span>
                  </div>
                  <h2 className="text-lg sm:text-xl font-extrabold">
                    {active.section} {active.gemName}
                    {active.color || active.shape ? (
                      <span className="text-sm font-medium ml-2" style={{ color: "var(--muted)" }}>
                        {[active.color, active.shape].filter(Boolean).join(" · ")}
                      </span>
                    ) : null}
                  </h2>
                </div>

                {/* 並排對比選單 */}
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <div className="flex items-center gap-1.5 flex-1 sm:flex-initial">
                    <Columns2 className="w-4 h-4 shrink-0" style={{ color: "var(--muted)" }} />
                    <select
                      value={compareBookNo ?? ""}
                      onChange={(e) => setCompareBookNo(e.target.value ? Number(e.target.value) : null)}
                      className="codex-select !min-h-[42px] text-xs sm:text-sm sm:max-w-[260px]"
                    >
                      <option value="">＋ 選第二張實拍圖並排對比</option>
                      {entries
                        .filter((e) => e.bookNo !== active.bookNo)
                        .map((e) => (
                          <option key={e.bookNo} value={e.bookNo}>
                            {e.code} · {e.gemName} ({NATURE_META[e.nature].label})
                          </option>
                        ))}
                    </select>
                  </div>
                  {compareBookNo && (
                    <button
                      type="button"
                      onClick={() => setCompareBookNo(null)}
                      className="codex-btn-outline !min-h-[42px] !px-3 text-xs"
                    >
                      取消對比
                    </button>
                  )}
                </div>
              </div>

              {/* 實拍圖顯示區（單圖 / 與自拍實機圖並排 / 與第二張標準實拍圖並排） */}
              <div
                className={`grid gap-3 ${
                  userLivePhoto || compareEntry ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1"
                }`}
              >
                {/* 使用者當場拍攝的實機圖（若有上傳，優先放左側方便肉眼比對） */}
                {userLivePhoto && (
                  <div className="border overflow-hidden flex flex-col" style={{ borderColor: "var(--info)" }}>
                    <div
                      className="px-3 py-2 text-xs font-bold flex items-center justify-between"
                      style={{ background: "var(--info-bg)", color: "var(--info)" }}
                    >
                      <span className="inline-flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" /> 您的實機拍攝圖譜（待判讀樣品）
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setLightboxZoom(100);
                          setLightbox({ title: "您的實機拍攝 FTIR 圖譜", src: userLivePhoto });
                        }}
                        className="underline inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <ZoomIn className="w-3.5 h-3.5" /> 放大
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setLightboxZoom(100);
                        setLightbox({ title: "您的實機拍攝 FTIR 圖譜", src: userLivePhoto });
                      }}
                      className="bg-black/90 p-1.5 flex-1 flex items-center justify-center cursor-zoom-in"
                    >
                      <img
                        src={userLivePhoto}
                        alt="待測實機 FTIR 圖譜"
                        className="w-full max-h-[540px] object-contain"
                      />
                    </button>
                  </div>
                )}

                {/* 主選實拍圖譜 */}
                <div className="border overflow-hidden flex flex-col" style={{ borderColor: "var(--border-strong)" }}>
                  <div
                    className="px-3 py-2 text-xs font-bold flex items-center justify-between gap-2"
                    style={{ background: "var(--surface-2)" }}
                  >
                    <span className="truncate">
                      標準圖譜：{active.code} · {active.gemName}（p.{active.page}）
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setLightboxZoom(100);
                        setLightbox({
                          title: `${active.code} · ${active.section} ${active.gemName}（${active.treatmentLabel}）`,
                          subtitle: `原書第 ${active.page} 頁｜${active.chapter}`,
                          src: withBasePath(active.photoPath),
                        });
                      }}
                      className="underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> 全螢幕放大
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setLightboxZoom(100);
                      setLightbox({
                        title: `${active.code} · ${active.section} ${active.gemName}（${active.treatmentLabel}）`,
                        subtitle: `原書第 ${active.page} 頁｜${active.chapter}`,
                        src: withBasePath(active.photoPath),
                      });
                    }}
                    className="bg-neutral-100 dark:bg-neutral-900 p-1 flex-1 flex items-center justify-center cursor-zoom-in"
                  >
                    <img
                      src={withBasePath(active.photoPath)}
                      alt={`${active.code} ${active.gemName} FTIR 實拍圖譜`}
                      loading="lazy"
                      className="w-full max-h-[680px] object-contain"
                    />
                  </button>
                </div>

                {/* 第二張對照實拍圖 */}
                {compareEntry && (
                  <div className="border overflow-hidden flex flex-col" style={{ borderColor: "var(--text)" }}>
                    <div
                      className="px-3 py-2 text-xs font-bold flex items-center justify-between gap-2"
                      style={{ background: "var(--surface-2)" }}
                    >
                      <span className="truncate">
                        對照圖譜：{compareEntry.code} · {compareEntry.gemName}（{compareEntry.treatmentLabel}）
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setLightboxZoom(100);
                          setLightbox({
                            title: `${compareEntry.code} · ${compareEntry.section} ${compareEntry.gemName}（${compareEntry.treatmentLabel}）`,
                            subtitle: `原書第 ${compareEntry.page} 頁｜${compareEntry.chapter}`,
                            src: withBasePath(compareEntry.photoPath),
                          });
                        }}
                        className="underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> 放大
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setLightboxZoom(100);
                        setLightbox({
                          title: `${compareEntry.code} · ${compareEntry.section} ${compareEntry.gemName}（${compareEntry.treatmentLabel}）`,
                          subtitle: `原書第 ${compareEntry.page} 頁｜${compareEntry.chapter}`,
                          src: withBasePath(compareEntry.photoPath),
                        });
                      }}
                      className="bg-neutral-100 dark:bg-neutral-900 p-1 flex-1 flex items-center justify-center cursor-zoom-in"
                    >
                      <img
                        src={withBasePath(compareEntry.photoPath)}
                        alt={`${compareEntry.code} ${compareEntry.gemName} FTIR 實拍圖譜`}
                        loading="lazy"
                        className="w-full max-h-[680px] object-contain"
                      />
                    </button>
                  </div>
                )}
              </div>

              {/* 整理後之繁體中文波數峰位與判讀說明 */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="codex-panel p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">紅外反射圖譜重點</span>
                    {active.reflectionRange && (
                      <span className="text-[11px] font-mono" style={{ color: "var(--muted)" }}>
                        {active.reflectionRange} cm⁻¹
                      </span>
                    )}
                  </div>
                  {active.reflectionPeaks.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {active.reflectionPeaks.map((p) => {
                        const hit = queriedWavenumbers.some((q) => Math.abs(q - p) <= 25);
                        return (
                          <span
                            key={`r-${p}`}
                            className={`codex-badge font-mono !text-xs ${hit ? "codex-badge-danger" : ""}`}
                          >
                            {p} cm⁻¹
                          </span>
                        );
                      })}
                    </div>
                  )}
                  <p className="text-xs sm:text-sm leading-relaxed" style={{ color: "var(--text-soft)" }}>
                    {active.reflectionSummary || "無反射圖譜說明"}
                  </p>
                </div>

                <div className="codex-panel p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">紅外透射圖譜重點</span>
                    {active.transmissionRange && (
                      <span className="text-[11px] font-mono" style={{ color: "var(--muted)" }}>
                        {active.transmissionRange} cm⁻¹
                      </span>
                    )}
                  </div>
                  {active.transmissionPeaks.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {active.transmissionPeaks.map((p) => {
                        const hit = queriedWavenumbers.some((q) => Math.abs(q - p) <= 25);
                        return (
                          <span
                            key={`t-${p}`}
                            className={`codex-badge font-mono !text-xs ${hit ? "codex-badge-danger" : ""}`}
                          >
                            {p} cm⁻¹
                          </span>
                        );
                      })}
                    </div>
                  )}
                  <p className="text-xs sm:text-sm leading-relaxed" style={{ color: "var(--text-soft)" }}>
                    {active.transmissionSummary || "該樣品檢測不出紅外透射圖譜"}
                  </p>
                </div>
              </div>

              {active.gemParams && (
                <div className="border p-3.5 text-xs sm:text-sm leading-relaxed" style={{ borderColor: "var(--border)" }}>
                  <span className="font-bold mr-1.5">樣品物性與顯微參數：</span>
                  <span style={{ color: "var(--text-soft)" }}>{active.gemParams}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 高解析放大燈箱（支援 100%–280% 縮放檢視波數數字與小峰） */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col p-3 sm:p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="codex-card max-w-5xl w-full mx-auto flex flex-col max-h-[94dvh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-3.5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
              style={{ borderColor: "var(--border)", background: "var(--surface)" }}
            >
              <div className="min-w-0">
                <div className="font-bold text-sm sm:text-base truncate">{lightbox.title}</div>
                {lightbox.subtitle && (
                  <div className="text-xs" style={{ color: "var(--muted)" }}>
                    {lightbox.subtitle}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <label className="flex items-center gap-1.5 text-xs font-mono">
                  <span>縮放 {lightboxZoom}%</span>
                  <input
                    type="range"
                    min={100}
                    max={280}
                    step={10}
                    value={lightboxZoom}
                    onChange={(e) => setLightboxZoom(Number(e.target.value))}
                    className="w-24 sm:w-32"
                  />
                </label>
                {lightboxZoom !== 100 && (
                  <button
                    type="button"
                    onClick={() => setLightboxZoom(100)}
                    className="codex-btn-outline !min-h-[38px] !px-2.5 text-xs"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLightbox(null)}
                  className="codex-btn-primary !min-h-[40px] !px-3.5 text-xs sm:text-sm"
                >
                  <X className="w-4 h-4" /> 關閉
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-neutral-950 p-2">
              <div
                className="mx-auto transition-all"
                style={{ width: `${lightboxZoom}%`, minWidth: "100%" }}
              >
                <img
                  src={lightbox.src}
                  alt={lightbox.title}
                  className="w-full h-auto block mx-auto"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
