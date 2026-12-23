"use client";

import React, { useMemo, useRef, useState } from "react";
import { Upload, Eye, EyeOff, RotateCcw, Layers, CheckCircle2, ExternalLink } from "lucide-react";
import type { FtirSpectrumEntry } from "@/types/codex";
import { generateSyntheticFtirCurve, getMeasuredFtirMeta } from "@/data/ftir-all";

interface FtirChartViewerProps {
  primary: FtirSpectrumEntry;
  compareEntry?: FtirSpectrumEntry | null;
  customCurve?: { label: string; points: Array<[number, number]> } | null;
  highlightWavenumbers?: number[];
  /** 若提供則用於精簡四宮格預覽模式 */
  compact?: boolean;
  forcedRange?: [number, number]; // [maxWn, minWn]
  forcedYMode?: "transmittance" | "absorbance" | "reflectance";
  strokeColor?: string;
}

const PRESET_WINDOWS: Array<{ label: string; max: number; min: number }> = [
  { label: "6000–1000（常用全段）", max: 6000, min: 1000 },
  { label: "4000–2000（翡翠/剛玉/祖母綠窗）", max: 4000, min: 2000 },
  { label: "4000–1000（鑽石分型全窗）", max: 4000, min: 1000 },
  { label: "6000–4000（近紅外 NIR）", max: 6000, min: 4000 },
  { label: "1600–400（反射指紋區）", max: 1600, min: 400 },
];

export function FtirChartViewer({
  primary,
  compareEntry,
  customCurve,
  highlightWavenumbers = [],
  compact = false,
  forcedRange,
  forcedYMode,
  strokeColor,
}: FtirChartViewerProps) {
  const [maxWn, setMaxWn] = useState<number>(
    forcedRange ? forcedRange[0] : primary.mode === "reflection" ? 1600 : 6000
  );
  const [minWn, setMinWn] = useState<number>(
    forcedRange ? forcedRange[1] : primary.mode === "reflection" ? 400 : 1000
  );
  const [yMode, setYMode] = useState<"transmittance" | "absorbance" | "reflectance">(
    forcedYMode || (primary.mode === "reflection" ? "reflectance" : "transmittance")
  );
  const [showPeakTags, setShowPeakTags] = useState<boolean>(!compact);
  const [hoverWn, setHoverWn] = useState<number | null>(null);

  // 手機翻拍圖譜透明疊圖校準
  const [overlayImg, setOverlayImg] = useState<string | null>(null);
  const [showOverlay, setShowOverlay] = useState<boolean>(true);
  const [overlayOpacity, setOverlayOpacity] = useState<number>(0.48);
  const [overlayOffsetX, setOverlayOffsetX] = useState<number>(0);
  const [overlayScaleX, setOverlayScaleX] = useState<number>(100);
  const fileRef = useRef<HTMLInputElement>(null);

  // 切換主圖譜時自動對齊最合適的實務波段視窗（翡翠自動開 4000–2000 或 6000–1000、反射自動開 1600–400）
  React.useEffect(() => {
    if (forcedRange) {
      setMaxWn(forcedRange[0]);
      setMinWn(forcedRange[1]);
    } else if (primary.mode === "reflection") {
      setYMode("reflectance");
      if (primary.keyWavenumbers.some((k) => k > 2000)) {
        setMaxWn(4000);
        setMinWn(400);
      } else {
        setMaxWn(1600);
        setMinWn(400);
      }
    } else {
      setYMode("transmittance");
      if (primary.gemCategory === "jadeite" && primary.code !== "JAD-T03" && primary.code !== "JAD-T05") {
        setMaxWn(4000);
        setMinWn(2000);
      } else {
        setMaxWn(6000);
        setMinWn(1000);
      }
    }
    if (forcedYMode) {
      setYMode(forcedYMode);
    }
  }, [primary.code, primary.mode, primary.gemCategory, primary.keyWavenumbers, forcedRange, forcedYMode]);

  const W = compact ? 520 : 900;
  const H = compact ? 250 : 350;
  const padL = compact ? 44 : 58;
  const padR = compact ? 16 : 24;
  const padT = compact ? 16 : 26;
  const padB = compact ? 32 : 44;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const toX = (wn: number) => {
    const ratio = (maxWn - wn) / (maxWn - minWn);
    return padL + ratio * plotW;
  };

  const toY = (val: number) => {
    if (yMode === "transmittance" || yMode === "reflectance") {
      const clamped = Math.max(0, Math.min(100, val));
      return padT + (1 - clamped / 100) * plotH;
    }
    const clamped = Math.max(0, Math.min(2.0, val));
    return padT + (1 - clamped / 2.0) * plotH;
  };

  const measuredMeta = useMemo(
    () => getMeasuredFtirMeta(primary.code, yMode, primary.mode),
    [primary.code, yMode, primary.mode]
  );

  const primaryPoints = useMemo(
    () =>
      generateSyntheticFtirCurve(primary, {
        minWavenumber: minWn,
        maxWavenumber: maxWn,
        step: compact ? 6 : 4,
        yAxisMode: yMode,
      }),
    [primary, minWn, maxWn, yMode, compact]
  );

  const comparePoints = useMemo(() => {
    if (!compareEntry) return null;
    return generateSyntheticFtirCurve(compareEntry, {
      minWavenumber: minWn,
      maxWavenumber: maxWn,
      step: 4,
      yAxisMode: yMode,
    });
  }, [compareEntry, minWn, maxWn, yMode]);

  const buildPath = (pts: Array<{ x: number; y: number }>) =>
    pts
      .map((p, idx) => `${idx === 0 ? "M" : "L"}${toX(p.x).toFixed(1)},${toY(p.y).toFixed(1)}`)
      .join(" ");

  const customPath = useMemo(() => {
    if (!customCurve || customCurve.points.length < 2) return null;
    const inRange = customCurve.points.filter(([x]) => x >= minWn && x <= maxWn);
    if (inRange.length < 2) return null;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [, y] of inRange) {
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const span = maxY - minY || 1;
    return inRange
      .map(([x, y], idx) => {
        const norm = (y - minY) / span;
        const mappedY = padT + (1 - norm * 0.92 - 0.04) * plotH;
        return `${idx === 0 ? "M" : "L"}${toX(x).toFixed(1)},${mappedY.toFixed(1)}`;
      })
      .join(" ");
  }, [customCurve, minWn, maxWn, padT, plotH]);

  const xTicks = useMemo(() => {
    const span = maxWn - minWn;
    const step = span <= 1500 ? 200 : span <= 2500 ? 500 : 500;
    const arr: number[] = [];
    const first = Math.floor(maxWn / step) * step;
    for (let w = first; w >= minWn; w -= step) {
      arr.push(w);
    }
    return arr;
  }, [maxWn, minWn]);

  const yTicks =
    yMode === "absorbance" ? [0, 0.5, 1.0, 1.5, 2.0] : [0, 20, 40, 60, 80, 100];

  // 依品項處理狀態給予實機 FTIR 常見曲線色（天然深藍黑、處理紫紅、蠟磚紅）
  const mainStroke =
    strokeColor ||
    (primary.nature === "treated"
      ? "#9333ea"
      : primary.code === "JAD-T02"
      ? "#b91c1c"
      : primary.nature === "synthetic"
      ? "#b91c1c"
      : "#1e293b");

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      setOverlayImg(String(reader.result || ""));
      setShowOverlay(true);
    };
    reader.readAsDataURL(f);
    e.target.value = "";
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    if (relX < padL || relX > W - padR) {
      setHoverWn(null);
      return;
    }
    const ratio = (relX - padL) / plotW;
    const wn = Math.round(maxWn - ratio * (maxWn - minWn));
    setHoverWn(wn);
  };

  return (
    <div className="space-y-2.5">
      {/* 控制列（完整模式才顯示） */}
      {!compact && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b"
          style={{ borderColor: "var(--border)" }}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESET_WINDOWS.map((pw) => {
              const active = maxWn === pw.max && minWn === pw.min;
              return (
                <button
                  key={pw.label}
                  type="button"
                  onClick={() => {
                    setMaxWn(pw.max);
                    setMinWn(pw.min);
                    if (pw.min === 400 && pw.max === 1600) setYMode("reflectance");
                  }}
                  className={
                    active
                      ? "codex-btn-primary !py-1 !px-2 text-xs"
                      : "codex-btn-outline !py-1 !px-2 text-xs"
                  }
                >
                  {pw.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setYMode("transmittance")}
              className={
                yMode === "transmittance"
                  ? "codex-btn-primary !py-1 !px-2 text-xs"
                  : "codex-btn-outline !py-1 !px-2 text-xs"
              }
            >
              穿透 %T
            </button>
            <button
              type="button"
              onClick={() => setYMode("absorbance")}
              className={
                yMode === "absorbance"
                  ? "codex-btn-primary !py-1 !px-2 text-xs"
                  : "codex-btn-outline !py-1 !px-2 text-xs"
              }
            >
              吸光 Abs
            </button>
            <button
              type="button"
              onClick={() => setYMode("reflectance")}
              className={
                yMode === "reflectance"
                  ? "codex-btn-primary !py-1 !px-2 text-xs"
                  : "codex-btn-outline !py-1 !px-2 text-xs"
              }
            >
              反射 %R
            </button>

            <button
              type="button"
              onClick={() => setShowPeakTags((v) => !v)}
              className="codex-btn-outline !py-1 !px-2 text-xs"
              title="顯示或隱藏波數標籤（純淨實機圖面）"
            >
              {showPeakTags ? "隱藏標註" : "顯示標註"}
            </button>

            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="codex-btn-outline !py-1 !px-2 text-xs"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>翻拍疊圖</span>
            </button>
            {overlayImg && (
              <button
                type="button"
                onClick={() => setShowOverlay((v) => !v)}
                className="codex-btn-outline !py-1 !px-2 text-xs"
              >
                {showOverlay ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>
        </div>
      )}

      {/* 翻拍疊圖微調條 */}
      {!compact && overlayImg && showOverlay && (
        <div className="codex-panel p-2.5 flex flex-wrap items-center gap-4 text-xs">
          <span className="font-semibold flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5" />
            翻拍圖對齊微調
          </span>
          <label className="flex items-center gap-1.5">
            <span>透明度</span>
            <input
              type="range"
              min={10}
              max={90}
              value={Math.round(overlayOpacity * 100)}
              onChange={(e) => setOverlayOpacity(Number(e.target.value) / 100)}
            />
          </label>
          <label className="flex items-center gap-1.5">
            <span>左右校準</span>
            <input
              type="range"
              min={-160}
              max={160}
              value={overlayOffsetX}
              onChange={(e) => setOverlayOffsetX(Number(e.target.value))}
            />
          </label>
          <label className="flex items-center gap-1.5">
            <span>寬度縮放</span>
            <input
              type="range"
              min={70}
              max={140}
              value={overlayScaleX}
              onChange={(e) => setOverlayScaleX(Number(e.target.value))}
            />
          </label>
          <button
            type="button"
            onClick={() => {
              setOverlayOffsetX(0);
              setOverlayScaleX(100);
              setOverlayOpacity(0.48);
            }}
            className="codex-btn-outline !py-0.5 !px-2 text-xs ml-auto"
          >
            <RotateCcw className="w-3 h-3" /> 重置
          </button>
          <button
            type="button"
            onClick={() => setOverlayImg(null)}
            className="text-xs underline"
            style={{ color: "var(--danger)" }}
          >
            移除
          </button>
        </div>
      )}

      {/* 真實儀器風格純淨白框畫布（對齊 Nicolet/Bruker 實機顯示） */}
      <div
        className="relative w-full border overflow-hidden"
        style={{ background: "#ffffff", borderColor: "var(--border-strong)" }}
      >
        {!compact && overlayImg && showOverlay && (
          <div
            className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-hidden"
            style={{ opacity: overlayOpacity }}
          >
            <img
              src={overlayImg}
              alt="翻拍光譜疊圖"
              style={{
                width: `${overlayScaleX}%`,
                height: "100%",
                objectFit: "contain",
                transform: `translateX(${overlayOffsetX}px)`,
              }}
            />
          </div>
        )}

        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="relative z-10 w-full h-auto block select-none"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverWn(null)}
        >
          {/* 儀器實機風格：極淡輔助網格＋外框銳利刻度線 */}
          {xTicks.map((wn) => {
            const x = toX(wn);
            return (
              <g key={`x-${wn}`}>
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={H - padB}
                  stroke="#eceae4"
                  strokeWidth={0.7}
                />
                <line
                  x1={x}
                  y1={H - padB}
                  x2={x}
                  y2={H - padB + 5}
                  stroke="#141414"
                  strokeWidth={1}
                />
                <text
                  x={x}
                  y={H - padB + 17}
                  textAnchor="middle"
                  fontSize={compact ? "10" : "11"}
                  fill="#262626"
                >
                  {wn}
                </text>
              </g>
            );
          })}

          {yTicks.map((val) => {
            const y = toY(val);
            return (
              <g key={`y-${val}`}>
                <line
                  x1={padL - 4}
                  y1={y}
                  x2={padL}
                  y2={y}
                  stroke="#141414"
                  strokeWidth={1}
                />
                <text
                  x={padL - 7}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize={compact ? "9.5" : "10.5"}
                  fill="#404040"
                >
                  {yMode === "absorbance" ? val.toFixed(1) : `${val}`}
                </text>
              </g>
            );
          })}

          {/* 實機黑色方框座標軸 */}
          <rect
            x={padL}
            y={padT}
            width={plotW}
            height={plotH}
            fill="none"
            stroke="#141414"
            strokeWidth={1.1}
          />

          {!compact && (
            <>
              <text
                x={padL + plotW / 2}
                y={H - 6}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="600"
                fill="#404040"
              >
                Wavenumber (cm⁻¹)
              </text>
              <text
                x={15}
                y={padT + plotH / 2}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill="#404040"
                transform={`rotate(-90 15 ${padT + plotH / 2})`}
              >
                {yMode === "transmittance"
                  ? "% Transmittance"
                  : yMode === "reflectance"
                  ? "% Reflectance"
                  : "Absorbance"}
              </text>
            </>
          )}

          {/* 反查波數高亮線 */}
          {highlightWavenumbers.map((hw) => {
            if (hw < minWn || hw > maxWn) return null;
            const hx = toX(hw);
            return (
              <line
                key={`hl-${hw}`}
                x1={hx}
                y1={padT}
                x2={hx}
                y2={H - padB}
                stroke="#d97706"
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
            );
          })}

          {/* 本單位標樣實測曲線 */}
          {customPath && (
            <path
              d={customPath}
              fill="none"
              stroke="#0369a1"
              strokeWidth={1.5}
            />
          )}

          {/* 疊加對照曲線 */}
          {comparePoints && (
            <path
              d={buildPath(comparePoints)}
              fill="none"
              stroke="#dc2626"
              strokeWidth={1.4}
              strokeDasharray="5 3"
            />
          )}

          {/* 主光譜曲線（銳利 1.5px 儀器實測感） */}
          <path
            d={buildPath(primaryPoints)}
            fill="none"
            stroke={mainStroke}
            strokeWidth={compact ? 1.35 : 1.55}
            strokeLinejoin="round"
          />

          {/* 診斷峰位標註（可一鍵隱藏看純淨實機圖） */}
          {showPeakTags &&
            primary.peaks
              .filter(
                (p) =>
                  p.pos >= minWn &&
                  p.pos <= maxWn &&
                  (p.diagnostic || primary.peaks.length <= 5)
              )
              .slice(0, 7)
              .map((p, idx) => {
                const px = toX(p.pos);
                const staggerY = padT + 14 + (idx % 3) * 14;
                return (
                  <g key={`pk-${p.pos}-${idx}`}>
                    <line
                      x1={px}
                      y1={staggerY + 3}
                      x2={px}
                      y2={H - padB}
                      stroke={p.diagnostic ? "#991b1b" : "#737373"}
                      strokeWidth={0.8}
                      strokeDasharray="2 2"
                      opacity={0.7}
                    />
                    <rect
                      x={px - 21}
                      y={staggerY - 10}
                      width={42}
                      height={13}
                      fill="#ffffff"
                      stroke={p.diagnostic ? "#991b1b" : "#a3a3a3"}
                      strokeWidth={0.8}
                    />
                    <text
                      x={px}
                      y={staggerY}
                      textAnchor="middle"
                      fontSize="9.8"
                      fontWeight="700"
                      fill={p.diagnostic ? "#991b1b" : "#141414"}
                    >
                      {p.pos}
                    </text>
                  </g>
                );
              })}

          {/* 滑鼠精準波數游標 */}
          {hoverWn !== null && (
            <g>
              <line
                x1={toX(hoverWn)}
                y1={padT}
                x2={toX(hoverWn)}
                y2={H - padB}
                stroke="#141414"
                strokeWidth={0.9}
              />
              <rect
                x={Math.min(W - padR - 82, Math.max(padL, toX(hoverWn) - 40))}
                y={padT + 2}
                width={80}
                height={17}
                fill="#141414"
              />
              <text
                x={Math.min(W - padR - 41, Math.max(padL + 40, toX(hoverWn)))}
                y={padT + 13.5}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fill="#ffffff"
              >
                {hoverWn} cm⁻¹
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* 圖例列 */}
      {!compact && (
        <div className="flex flex-wrap items-center gap-3 text-xs" style={{ color: "var(--muted)" }}>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 h-[2px] inline-block" style={{ background: mainStroke }} />
            <strong style={{ color: "var(--text)" }}>{primary.code}</strong> {primary.title}
          </span>
          {compareEntry && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-5 h-0 inline-block border-t-2 border-dashed border-red-600" />
              <strong className="text-red-600">{compareEntry.code}</strong> {compareEntry.title}
            </span>
          )}
          {customCurve && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-5 h-[2px] inline-block bg-sky-700" />
              <strong className="text-sky-700">本單位標樣</strong> {customCurve.label}
            </span>
          )}
          {measuredMeta ? (
            <a
              href={measuredMeta.rawFileUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={measuredMeta.specimenNote}
              className="ml-auto codex-badge codex-badge-success !text-[11px] font-bold inline-flex items-center gap-1 hover:opacity-80"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Caltech 實驗室實測原檔 · {measuredMeta.sampleId}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          ) : (
            <span className="ml-auto text-[11px]">※ 權威論文波數物理基準模型（移動游標可讀精確波數）</span>
          )}
        </div>
      )}
      {!compact && measuredMeta && (
        <div
          className="text-[11px] px-2.5 py-1.5 border flex flex-wrap items-center justify-between gap-2"
          style={{ background: "var(--success-bg)", borderColor: "var(--success-border)", color: "var(--success)" }}
        >
          <span>
            <strong>100% 實測數據曲線：</strong>
            {measuredMeta.specimenNote}
          </span>
          <a
            href={measuredMeta.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="underline font-bold inline-flex items-center gap-0.5 shrink-0"
          >
            Caltech 目錄頁 <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}
    </div>
  );
}
