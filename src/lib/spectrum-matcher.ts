import { ALL_FTIR_SPECTRA, generateSyntheticFtirCurve } from "@/data/ftir-all";
import type { FtirSpectrumEntry } from "@/types/codex";

export interface DetectedPeak {
  wavenumber: number;
  prominence: number;
}

export interface SpectrumMatchResult {
  entry: FtirSpectrumEntry;
  similarityPct: number;
  correlation: number;
  matchedWavenumbers: number[];
  peakScore: number;
}

/**
 * 純本機數學抓峰引擎（完全免 API Key）：
 * 針對穿透曲線（%T，吸收峰向下凹）或反射／吸光曲線（%R/Abs，特徵峰向上凸）
 * 自動以平滑濾波＋局部顯著度（Prominence）偵測出最關鍵的波數峰位。
 */
export function detectLocalPeaks(
  points: Array<[number, number]>,
  mode: "transmittance" | "reflectance" | "absorbance",
  maxPeaks = 10
): DetectedPeak[] {
  if (points.length < 15) return [];

  // 1. 依波數由高到低排序
  const sorted = [...points].sort((a, b) => b[0] - a[0]);

  // 2. 輕度 3 點移動平均去儀器高頻熱雜訊
  const ys = sorted.map((p) => p[1]);
  const smooth = ys.map((_, i) => {
    const a = ys[Math.max(0, i - 1)];
    const b = ys[i];
    const c = ys[Math.min(ys.length - 1, i + 1)];
    return (a + 2 * b + c) / 4;
  });

  // 統一轉成「峰值朝上」訊號（穿透 %T 顛倒，吸光與反射維持正向）
  const signal = mode === "transmittance" ? smooth.map((v) => -v) : smooth;
  const minS = Math.min(...signal);
  const maxS = Math.max(...signal);
  const span = maxS - minS || 1;
  const norm = signal.map((v) => (v - minS) / span);

  const candidates: DetectedPeak[] = [];
  const win = Math.max(3, Math.floor(sorted.length / 65));

  for (let i = win; i < sorted.length - win; i++) {
    const val = norm[i];
    // 排除貼底飽和平台（穿透 0% 整段平底不該拆成一堆雜峰）
    if (val > 0.985) continue;

    let isPeak = true;
    for (let j = i - win; j <= i + win; j++) {
      if (j !== i && norm[j] > val) {
        isPeak = false;
        break;
      }
    }
    if (!isPeak) continue;

    // 計算局部顯著度（與左右鄰域低點差）
    let leftMin = val;
    for (let j = Math.max(0, i - win * 4); j < i; j++) {
      if (norm[j] < leftMin) leftMin = norm[j];
    }
    let rightMin = val;
    for (let j = i + 1; j <= Math.min(sorted.length - 1, i + win * 4); j++) {
      if (norm[j] < rightMin) rightMin = norm[j];
    }
    const prominence = val - Math.max(leftMin, rightMin);
    if (prominence >= 0.06) {
      candidates.push({
        wavenumber: Math.round(sorted[i][0]),
        prominence: Number(prominence.toFixed(3)),
      });
    }
  }

  // 按顯著度排序，且彼此距離 < 28 cm⁻¹ 僅保留最強峰
  candidates.sort((a, b) => b.prominence - a.prominence);
  const filtered: DetectedPeak[] = [];
  for (const c of candidates) {
    if (!filtered.some((f) => Math.abs(f.wavenumber - c.wavenumber) < 28)) {
      filtered.push(c);
      if (filtered.length >= maxPeaks) break;
    }
  }
  return filtered.sort((a, b) => b.wavenumber - a.wavenumber);
}

/** 將不均勻波數點重採樣到固定網格，方便計算皮爾森相關係數 */
function resampleCurve(
  points: Array<[number, number]>,
  grid: number[]
): number[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0]); // 由小到大方便插值
  const out: number[] = [];
  let idx = 0;
  for (const x of grid) {
    while (idx < sorted.length - 2 && sorted[idx + 1][0] < x) {
      idx++;
    }
    const [x0, y0] = sorted[idx];
    const [x1, y1] = sorted[Math.min(sorted.length - 1, idx + 1)];
    if (x1 === x0) {
      out.push(y0);
    } else {
      const t = Math.max(0, Math.min(1, (x - x0) / (x1 - x0)));
      out.push(y0 + t * (y1 - y0));
    }
  }
  return out;
}

function pearsonCorrelation(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 5) return 0;
  let sumA = 0;
  let sumB = 0;
  for (let i = 0; i < n; i++) {
    sumA += a[i];
    sumB += b[i];
  }
  const meanA = sumA / n;
  const meanB = sumB / n;
  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  if (denA <= 1e-9 || denB <= 1e-9) return 0;
  return num / Math.sqrt(denA * denB);
}

/**
 * 純本機 98 張 FTIR 自動比對引擎（免 API Key、0.1 秒出結果）：
 * 結合「波形皮爾森相關係數（60%）」＋「關鍵特徵波數命中率（40%）」雙指標排序。
 */
export function matchCurveAgainstCodex(
  userPoints: Array<[number, number]>,
  mode: "transmittance" | "reflectance" | "absorbance",
  gemCategoryFilter?: string
): {
  detectedPeaks: DetectedPeak[];
  matches: SpectrumMatchResult[];
  minWn: number;
  maxWn: number;
} {
  if (userPoints.length < 10) {
    return { detectedPeaks: [], matches: [], minWn: 1000, maxWn: 6000 };
  }

  const xs = userPoints.map((p) => p[0]);
  const minWn = Math.max(400, Math.min(...xs));
  const maxWn = Math.min(6000, Math.max(...xs));
  const detectedPeaks = detectLocalPeaks(userPoints, mode, 10);

  // 建立 160 個均勻重採樣波數點（由小到大）
  const grid: number[] = [];
  const N = 160;
  for (let i = 0; i < N; i++) {
    grid.push(minWn + (i / (N - 1)) * (maxWn - minWn));
  }
  const userVec = resampleCurve(userPoints, grid);

  const pool = ALL_FTIR_SPECTRA.filter((entry) => {
    if (mode === "reflectance" && entry.mode === "transmission") return false;
    if (mode !== "reflectance" && entry.mode === "reflection") return false;
    if (gemCategoryFilter && gemCategoryFilter !== "all") {
      if (gemCategoryFilter === "ruby" || gemCategoryFilter === "sapphire") {
        return entry.gemCategory === "ruby" || entry.gemCategory === "sapphire";
      }
      return entry.gemCategory === gemCategoryFilter;
    }
    return true;
  });

  const results: SpectrumMatchResult[] = [];
  for (const entry of pool) {
    const refPts = generateSyntheticFtirCurve(entry, {
      minWavenumber: Math.floor(minWn),
      maxWavenumber: Math.ceil(maxWn),
      step: Math.max(8, Math.round((maxWn - minWn) / 220)),
      yAxisMode: mode,
    }).map((p): [number, number] => [p.x, p.y]);

    const refVec = resampleCurve(refPts, grid);
    const corr = pearsonCorrelation(userVec, refVec);
    const corrNorm = Math.max(0, (corr + 1) / 2); // 0..1

    // 特徵峰波數交叉命中
    const matchedWn: number[] = [];
    const inRangeRefPeaks = entry.keyWavenumbers.filter((w) => w >= minWn - 30 && w <= maxWn + 30);
    for (const dp of detectedPeaks) {
      if (inRangeRefPeaks.some((rw) => Math.abs(rw - dp.wavenumber) <= 32)) {
        matchedWn.push(dp.wavenumber);
      }
    }
    const peakRatio =
      inRangeRefPeaks.length > 0
        ? Math.min(1, matchedWn.length / Math.min(inRangeRefPeaks.length, 4))
        : 0.45;

    const combined = corrNorm * 0.62 + peakRatio * 0.38;
    results.push({
      entry,
      similarityPct: Math.min(99, Math.max(12, Math.round(combined * 100))),
      correlation: Number(corr.toFixed(3)),
      matchedWavenumbers: matchedWn,
      peakScore: Number(peakRatio.toFixed(2)),
    });
  }

  results.sort((a, b) => b.similarityPct - a.similarityPct);
  return {
    detectedPeaks,
    matches: results.slice(0, 8),
    minWn: Math.round(minWn),
    maxWn: Math.round(maxWn),
  };
}

/**
 * 免 API Key「手機翻拍螢幕照」兩點校準曲線數位化抽取器：
 * 鑑定師在照片上點出左刻度點（如 4000 cm⁻¹）與右刻度點（如 2000 cm⁻¹），
 * 本函式自動在曲線繪圖框內逐行掃描最深／最高飽和度曲線像素，數位化轉成標準 (波數, 強度) 陣列！
 */
export function extractCurveFromPhotoCanvas(
  canvas: HTMLCanvasElement,
  leftPx: { x: number; y: number },
  rightPx: { x: number; y: number },
  topRatio: number,
  bottomRatio: number,
  leftWn: number,
  rightWn: number
): Array<[number, number]> {
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];
  const W = canvas.width;
  const H = canvas.height;
  const xStart = Math.max(0, Math.min(leftPx.x, rightPx.x));
  const xEnd = Math.min(W - 1, Math.max(leftPx.x, rightPx.x));
  const yTop = Math.max(0, Math.round(H * topRatio));
  const yBot = Math.min(H - 1, Math.round(H * bottomRatio));
  if (xEnd - xStart < 20 || yBot - yTop < 20) return [];

  const imgData = ctx.getImageData(xStart, yTop, xEnd - xStart + 1, yBot - yTop + 1).data;
  const boxW = xEnd - xStart + 1;
  const boxH = yBot - yTop + 1;

  // 估算背景平均亮度（取上下緣與稀疏採樣的中位亮度）
  let bgSum = 0;
  let bgCnt = 0;
  for (let y = 0; y < boxH; y += Math.max(1, Math.floor(boxH / 16))) {
    for (let x = 0; x < boxW; x += Math.max(1, Math.floor(boxW / 16))) {
      const i = (y * boxW + x) * 4;
      bgSum += (imgData[i] + imgData[i + 1] + imgData[i + 2]) / 3;
      bgCnt++;
    }
  }
  const bgLuma = bgCnt ? bgSum / bgCnt : 240;
  const isLightBg = bgLuma >= 125;

  const samples = 220;
  const rawPts: Array<[number, number]> = [];
  let lastValidY = boxH * 0.5;

  for (let s = 0; s < samples; s++) {
    const col = Math.round((s / (samples - 1)) * (boxW - 1));
    let bestScore = -1;
    let bestY = -1;

    // 避開最上與最下 3% 黑色圖框線
    const yMin = Math.round(boxH * 0.03);
    const yMax = Math.round(boxH * 0.97);

    for (let y = yMin; y <= yMax; y++) {
      const i = (y * boxW + col) * 4;
      const r = imgData[i];
      const g = imgData[i + 1];
      const b = imgData[i + 2];
      const luma = (r + g + b) / 3;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      // 淺底找深色或高彩度曲線（紫紅/深藍/黑線）；深底找亮色曲線
      const contrast = isLightBg ? (255 - luma) + sat * 1.15 : luma + sat * 0.9;
      // 略微偏好連續軌跡避免跳到邊框雜點
      const continuityBonus = Math.max(0, 22 - Math.abs(y - lastValidY) * 0.12);
      const score = contrast + continuityBonus;
      if (score > bestScore && contrast > 55) {
        bestScore = score;
        bestY = y;
      }
    }

    const finalY = bestY >= 0 ? bestY : lastValidY;
    lastValidY = finalY;

    const ratioX = s / (samples - 1);
    const wn = leftWn - ratioX * (leftWn - rightWn);
    const valPct = (1 - (finalY - yMin) / Math.max(1, yMax - yMin)) * 100;
    rawPts.push([Number(wn.toFixed(1)), Number(valPct.toFixed(2))]);
  }

  return rawPts;
}
