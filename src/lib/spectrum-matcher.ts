import { ALL_FTIR_SPECTRA, generateSyntheticFtirCurve } from "@/data/ftir-all";
import { FTIR_BOOK_190_ENTRIES } from "@/data/ftir-book-entries";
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
  peakCosine?: number;
}

/** 合併內建 98 筆法典標準譜 ＋ 190 筆實拍圖譜（266 通道）＝ 364 筆可比對光譜庫 */
export const ALL_MATCHABLE_FTIR_SPECTRA: FtirSpectrumEntry[] = [
  ...FTIR_BOOK_190_ENTRIES,
  ...ALL_FTIR_SPECTRA,
];

/** 滾動視窗下包絡線基線扣除（消除傾斜基線與散射背景） */
function removeBaseline(signal: number[], halfWin: number): number[] {
  const n = signal.length;
  const baseline = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    let minVal = signal[i];
    const start = Math.max(0, i - halfWin);
    const end = Math.min(n - 1, i + halfWin);
    for (let j = start; j <= end; j++) {
      if (signal[j] < minVal) minVal = signal[j];
    }
    baseline[i] = minVal;
  }
  // 輕度平滑基線避免折角
  const smoothBase = new Array<number>(n);
  const bw = Math.max(2, Math.floor(halfWin / 3));
  for (let i = 0; i < n; i++) {
    let sum = 0;
    let cnt = 0;
    for (let j = Math.max(0, i - bw); j <= Math.min(n - 1, i + bw); j++) {
      sum += baseline[j];
      cnt++;
    }
    smoothBase[i] = cnt ? sum / cnt : baseline[i];
  }
  return signal.map((v, i) => Math.max(0, v - smoothBase[i]));
}

/**
 * 純本機數學抓峰引擎（含基線扣除與局部顯著度過濾）：
 * 針對穿透曲線（%T，吸收峰向下凹）或反射／吸光曲線（%R/Abs，特徵峰向上凸）
 * 自動以平滑濾波＋滾動基線扣除＋局部顯著度偵測出最關鍵的波數峰位。
 */
export function detectLocalPeaks(
  points: Array<[number, number]>,
  mode: "transmittance" | "reflectance" | "absorbance",
  maxPeaks = 12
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
  const rawSignal = mode === "transmittance" ? smooth.map((v) => -v) : smooth;
  const minRaw = Math.min(...rawSignal);
  const shifted = rawSignal.map((v) => v - minRaw);

  // 3. 扣除傾斜基線
  const baseHalfWin = Math.max(8, Math.floor(sorted.length / 10));
  const detrended = removeBaseline(shifted, baseHalfWin);

  const maxS = Math.max(...detrended);
  const span = maxS || 1;
  const norm = detrended.map((v) => v / span);

  const candidates: DetectedPeak[] = [];
  const win = Math.max(3, Math.floor(sorted.length / 65));

  for (let i = win; i < sorted.length - win; i++) {
    const val = norm[i];
    if (val < 0.08) continue;

    // 排除貼頂飽和平台（穿透 0% 整段平底不該拆成一堆雜峰）
    const origMin = Math.min(...smooth);
    const origMax = Math.max(...smooth);
    const origSpan = origMax - origMin || 1;
    const origNorm = (smooth[i] - origMin) / origSpan;
    if (mode === "transmittance" && origNorm < 0.015) {
      // 僅當左右確實存在上升邊界時才排除平底中央
      const flatLeft = Math.abs(smooth[Math.max(0, i - 2)] - smooth[i]) / origSpan < 0.01;
      const flatRight = Math.abs(smooth[Math.min(smooth.length - 1, i + 2)] - smooth[i]) / origSpan < 0.01;
      if (flatLeft && flatRight) continue;
    }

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
    if (prominence >= 0.055) {
      candidates.push({
        wavenumber: Math.round(sorted[i][0]),
        prominence: Number(prominence.toFixed(3)),
      });
    }
  }

  // 按顯著度排序，且彼此距離 < 24 cm⁻¹ 僅保留最強峰
  candidates.sort((a, b) => b.prominence - a.prominence);
  const filtered: DetectedPeak[] = [];
  for (const c of candidates) {
    if (!filtered.some((f) => Math.abs(f.wavenumber - c.wavenumber) < 24)) {
      filtered.push(c);
      if (filtered.length >= maxPeaks) break;
    }
  }
  return filtered.sort((a, b) => b.wavenumber - a.wavenumber);
}

/** 將不均勻波數點重採樣到固定網格 */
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

/** 允許 ±maxShift 網格平移的最佳皮爾森相關係數（容許手機翻拍輕微校準誤差） */
function shiftTolerantCorrelation(a: number[], b: number[], maxShift = 2): number {
  let best = pearsonCorrelation(a, b);
  const n = Math.min(a.length, b.length);
  for (let s = -maxShift; s <= maxShift; s++) {
    if (s === 0) continue;
    const aStart = s > 0 ? s : 0;
    const bStart = s < 0 ? -s : 0;
    const len = n - Math.abs(s);
    if (len < 20) continue;
    const c = pearsonCorrelation(a.slice(aStart, aStart + len), b.slice(bStart, bStart + len));
    if (c > best) best = c;
  }
  return best;
}

/** 建立高斯展寬峰位向量（用於對波數輕微偏移高度容錯的餘弦相似度） */
function buildPeakGaussianVector(
  peaks: Array<{ wn: number; weight: number }>,
  grid: number[],
  sigma = 18
): number[] {
  const vec = new Array<number>(grid.length).fill(0);
  const inv2s2 = 1 / (2 * sigma * sigma);
  for (const p of peaks) {
    for (let i = 0; i < grid.length; i++) {
      const dx = grid[i] - p.wn;
      if (Math.abs(dx) > sigma * 3.2) continue;
      vec[i] += p.weight * Math.exp(-(dx * dx) * inv2s2);
    }
  }
  return vec;
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA <= 1e-9 || normB <= 1e-9) return 0;
  return dot / Math.sqrt(normA * normB);
}

/**
 * 雙引擎融合 FTIR 自動比對系統（364 筆光譜：190 張實拍圖譜 266 通道 ＋ 98 筆法典標準譜）：
 * 1. 高斯展寬峰位向量餘弦相似度 (50%)：容忍 ±15 cm⁻¹ 校準誤差，抑制雜峰干擾
 * 2. 雙向峰位 F1 命中率 (25%)：同時計入召回率與精確率，修正單峰資料假性 100% 問題
 * 3. 平移容錯基線扣除波形相關係數 (25%)：消除傾斜基線與輕微橫軸偏移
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
  const detectedPeaks = detectLocalPeaks(userPoints, mode, 12);

  // 建立 160 個均勻重採樣波數點（由小到大）
  const grid: number[] = [];
  const N = 160;
  for (let i = 0; i < N; i++) {
    grid.push(minWn + (i / (N - 1)) * (maxWn - minWn));
  }

  // 對使用者曲線做統一朝上＋基線扣除
  const rawUserVec = resampleCurve(userPoints, grid);
  const upUserVec = mode === "transmittance" ? rawUserVec.map((v) => -v) : rawUserVec;
  const userMin = Math.min(...upUserVec);
  const userVec = removeBaseline(
    upUserVec.map((v) => v - userMin),
    Math.max(8, Math.floor(N / 10))
  );

  // 使用者峰位高斯展寬向量
  const userPeakVec = buildPeakGaussianVector(
    detectedPeaks.map((p) => ({ wn: p.wavenumber, weight: 0.45 + p.prominence * 0.8 })),
    grid,
    18
  );

  const pool = ALL_MATCHABLE_FTIR_SPECTRA.filter((entry) => {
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

  const rawResults: SpectrumMatchResult[] = [];
  for (const entry of pool) {
    const refPts = generateSyntheticFtirCurve(entry, {
      minWavenumber: Math.floor(minWn),
      maxWavenumber: Math.ceil(maxWn),
      step: Math.max(8, Math.round((maxWn - minWn) / 220)),
      yAxisMode: mode,
    }).map((p): [number, number] => [p.x, p.y]);

    const rawRefVec = resampleCurve(refPts, grid);
    const upRefVec = mode === "transmittance" ? rawRefVec.map((v) => -v) : rawRefVec;
    const refMin = Math.min(...upRefVec);
    const refVec = removeBaseline(
      upRefVec.map((v) => v - refMin),
      Math.max(8, Math.floor(N / 10))
    );

    const corr = shiftTolerantCorrelation(userVec, refVec, 2);
    const corrNorm = Math.max(0, (corr + 1) / 2); // 0..1

    // 篩出落於本次比對波段內的標準峰位
    const inRangeRefPeaks = entry.keyWavenumbers.filter((w) => w >= minWn - 28 && w <= maxWn + 28);
    if (inRangeRefPeaks.length === 0 && entry.sourceKind === "book190") {
      continue;
    }

    // 1. 高斯展寬峰位向量餘弦相似度
    const refPeakVec = buildPeakGaussianVector(
      inRangeRefPeaks.map((wn) => {
        const meta = entry.peaks.find((p) => Math.abs(p.pos - wn) <= 2);
        return { wn, weight: meta?.diagnostic ? 1.0 : meta?.intensity ?? 0.72 };
      }),
      grid,
      18
    );
    const peakCos = detectedPeaks.length > 0 && inRangeRefPeaks.length > 0
      ? cosineSimilarity(userPeakVec, refPeakVec)
      : 0;

    // 2. 雙向峰位 F1 命中率（±28 cm⁻¹）
    const matchedUserWns: number[] = [];
    for (const dp of detectedPeaks) {
      if (inRangeRefPeaks.some((rw) => Math.abs(rw - dp.wavenumber) <= 28)) {
        matchedUserWns.push(dp.wavenumber);
      }
    }
    const matchedRefCount = inRangeRefPeaks.filter((rw) =>
      detectedPeaks.some((dp) => Math.abs(rw - dp.wavenumber) <= 28)
    ).length;

    const precision = detectedPeaks.length > 0 ? matchedUserWns.length / detectedPeaks.length : 0;
    const recall = inRangeRefPeaks.length > 0 ? matchedRefCount / inRangeRefPeaks.length : 0;
    const peakF1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

    // 實拍圖譜有真實照片覆核優勢，微幅加分 +0.015（同分時優先推薦實拍圖）
    const bookBonus = entry.sourceKind === "book190" ? 0.015 : 0;
    const combined = peakCos * 0.5 + peakF1 * 0.25 + corrNorm * 0.25 + bookBonus;

    rawResults.push({
      entry,
      similarityPct: Math.min(99, Math.max(10, Math.round(combined * 100))),
      correlation: Number(corr.toFixed(3)),
      matchedWavenumbers: matchedUserWns,
      peakScore: Number(peakF1.toFixed(2)),
      peakCosine: Number(peakCos.toFixed(3)),
    });
  }

  rawResults.sort((a, b) => b.similarityPct - a.similarityPct || (b.peakCosine || 0) - (a.peakCosine || 0));

  // 多樣性去重：同一「寶石＋天然/處理＋來源」最多保留 2 筆，讓鑑定師同時看到不同品種候選
  const finalResults: SpectrumMatchResult[] = [];
  const groupCount = new Map<string, number>();
  for (const r of rawResults) {
    const key = `${r.entry.gemName}|${r.entry.nature}|${r.entry.sourceKind || "codex"}`;
    const cnt = groupCount.get(key) || 0;
    if (cnt >= 2) continue;
    groupCount.set(key, cnt + 1);
    finalResults.push(r);
    if (finalResults.length >= 12) break;
  }

  return {
    detectedPeaks,
    matches: finalResults,
    minWn: Math.round(minWn),
    maxWn: Math.round(maxWn),
  };
}

/** 3 點中位數濾波（去除翻拍文字或垂直格線造成的尖銳跳點） */
function medianFilter3(arr: number[]): number[] {
  const n = arr.length;
  if (n < 3) return arr;
  const out = new Array<number>(n);
  out[0] = arr[0];
  out[n - 1] = arr[n - 1];
  for (let i = 1; i < n - 1; i++) {
    const a = arr[i - 1];
    const b = arr[i];
    const c = arr[i + 1];
    out[i] = Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
  }
  return out;
}

/**
 * 免 API Key「手機翻拍螢幕照／紙本圖譜」兩點校準曲線數位化抽取器：
 * 鑑定師在照片上點出左刻度點（如 4000 cm⁻¹）與右刻度點（如 2000 cm⁻¹），
 * 本函式以雙階段連續軌跡追蹤＋3 點中位濾波自動數位化轉成標準 (波數, 強度) 陣列！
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

  // 估算背景平均亮度（取上下緣與稀疏採樣）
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

  const samples = 240;
  const yMin = Math.round(boxH * 0.03);
  const yMax = Math.round(boxH * 0.97);
  const localRadius = Math.max(14, Math.round(boxH * 0.16));

  const yValues: number[] = [];
  let lastValidY = boxH * 0.5;
  let locked = false;

  const scorePixel = (col: number, y: number, refY: number): { contrast: number; score: number } => {
    const i = (y * boxW + col) * 4;
    const r = imgData[i];
    const g = imgData[i + 1];
    const b = imgData[i + 2];
    const luma = (r + g + b) / 3;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    // 淺底找深色或高彩度曲線（紫紅/深藍/紅/黑線）；深底找亮色曲線
    const contrast = isLightBg ? (255 - luma) + sat * 1.25 : luma + sat * 0.95;
    const continuityBonus = Math.max(0, 36 - Math.abs(y - refY) * 0.25);
    return { contrast, score: contrast + continuityBonus };
  };

  for (let s = 0; s < samples; s++) {
    const col = Math.round((s / (samples - 1)) * (boxW - 1));
    let bestScore = -1;
    let bestY = -1;

    // 階段 1：若已鎖定曲線，先在局部視窗內搜尋（避開邊框與標註文字）
    if (locked) {
      const sMin = Math.max(yMin, Math.round(lastValidY - localRadius));
      const sMax = Math.min(yMax, Math.round(lastValidY + localRadius));
      for (let y = sMin; y <= sMax; y++) {
        const { contrast, score } = scorePixel(col, y, lastValidY);
        if (score > bestScore && contrast > 50) {
          bestScore = score;
          bestY = y;
        }
      }
    }

    // 階段 2：若局部找不到強對比曲線，回退全高搜尋
    if (bestY < 0) {
      for (let y = yMin; y <= yMax; y++) {
        const { contrast, score } = scorePixel(col, y, lastValidY);
        if (score > bestScore && contrast > 58) {
          bestScore = score;
          bestY = y;
        }
      }
    }

    if (bestY >= 0) {
      locked = true;
      lastValidY = bestY;
    }
    yValues.push(lastValidY);
  }

  // 3 點中位數濾波去除文字標註／刻度線造成的尖刺
  const cleanYs = medianFilter3(yValues);

  const rawPts: Array<[number, number]> = [];
  for (let s = 0; s < samples; s++) {
    const ratioX = s / (samples - 1);
    const wn = leftWn - ratioX * (leftWn - rightWn);
    const valPct = (1 - (cleanYs[s] - yMin) / Math.max(1, yMax - yMin)) * 100;
    rawPts.push([Number(wn.toFixed(1)), Number(valPct.toFixed(2))]);
  }

  return rawPts;
}
