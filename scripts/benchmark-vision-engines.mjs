/**
 * 嚴格多模型 ＋ 特徵池化 ＋ 去中心化/CSLS ＋ 極端過亮過暗目鏡干擾 盲測實驗
 *
 * 實驗 1（600 張跨六大實驗室分層代表集，嚴格 Leave-One-Out 跨樣本盲測）：
 *   比較 3 套免 API Key ONNX 視覺骨幹：
 *     M1: Xenova/dinov2-small (q8, 23MB, 384D)
 *     M2: onnx-community/dinov2-with-registers-small (q8, 23MB, 384D)
 *     M3: onnx-community/dinov2-with-registers-base (q8, 87MB, 768D)
 *   同時比較：
 *     - 池化：CLS+MeanPatch vs CLS+MeanPatch+GeM(SalientPatch)
 *     - 排序：原始 Cosine vs Mean-Centering 去偏置 vs Mean-Centering + CSLS 樞紐抑制
 *
 * 實驗 2（50 題極端惡劣實拍拷打盲測 — 對照「舊版裸圖直推」vs「新版護色自動曝光＋目鏡裁切＋雙曝光包圍」）：
 *   1. 嚴重過亮過曝 (gamma 0.42 + +55)
 *   2. 嚴重過暗暗場 (gamma 2.45 + -35)
 *   3. 手機拍目鏡圓形黑圈 (42% 黑框) + 旋轉 90°
 *   4. 黃光色偏 + 霧白低對比 (對比壓縮 50%)
 *   5. 噩夢組合：過亮 + 目鏡黑圈 + 旋轉 270°
 */
import fs from "node:fs";
import path from "node:path";
import { pipeline, env, RawImage } from "@huggingface/transformers";

const ROOT = path.resolve(
  "c:/Users/user/Desktop/大千AI百寶袋/鑑定 收購品處理系統.手錶價格追蹤 採購外出系統/珠寶鑑定法典"
);
const MASTER_PATH = path.join(ROOT, "scripts/master-catalog.json");

// 先行精修剛剛人工稽核發現的 6 筆 GGTL / SSEF 標籤與 1 筆商店油瓶外拍圖
const rawMaster = JSON.parse(fs.readFileSync(MASTER_PATH, "utf8"));
const DROP_EXTRA = new Set(["SSEF-RUB-X009", "SSEF-RUB-X004", "SSEF-PEA-X003"]);
const master = rawMaster
  .filter((x) => !DROP_EXTRA.has(x.id))
  .map((x) => {
    const it = { ...x };
    if (it.id === "GGTL-OTH-0002") {
      it.gemCategory = "diamond";
      it.gemZh = "合成鑽石（HPHT 多重處理）";
    }
    if (it.id === "GGTL-RUB-0004") {
      it.statusTag = "heated_flux";
      it.statusZh = "高溫加熱／微殘留（TE2）";
    }
    if (it.id === "SSEF-RUB-X005") {
      it.statusTag = "heated";
      it.statusZh = "低溫熱處理（有燒）";
    }
    if (it.id === "SSEF-RUB-X010" || it.id === "SSEF-RUB-X011") {
      it.statusTag = "oil_resin";
      it.statusZh = "裂隙注油充填";
    }
    if (it.id === "SSEF-TOU-X005" || it.id === "SSEF-TOU-X006") {
      it.statusTag = "dyed_coated";
      it.statusZh = "管狀染紫仿無燒帕拉伊巴";
    }
    return it;
  });
fs.writeFileSync(MASTER_PATH, JSON.stringify(master, null, 2), "utf8");
console.log(`Master catalog cleaned: ${master.length} verified real lab photomicrographs.`);

// =========================================================================
// 導入與 src/lib/microscope-image-prep.ts 100% 相同之像素自動校正演算法
// =========================================================================
function luma(r, g, b) { return 0.299 * r + 0.587 * g + 0.114 * b; }

function rawImageToRgba(img) {
  const { width, height, channels, data } = img;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    if (channels >= 3) {
      rgba[i * 4] = data[i * channels];
      rgba[i * 4 + 1] = data[i * channels + 1];
      rgba[i * 4 + 2] = data[i * channels + 2];
      rgba[i * 4 + 3] = 255;
    } else {
      const v = data[i * channels];
      rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = v;
      rgba[i * 4 + 3] = 255;
    }
  }
  return { data: rgba, width, height };
}

function rgbaToRawImage(buf) {
  const { width, height, data } = buf;
  const rgb = new Uint8ClampedArray(width * height * 3);
  for (let i = 0; i < width * height; i++) {
    rgb[i * 3] = data[i * 4];
    rgb[i * 3 + 1] = data[i * 4 + 1];
    rgb[i * 3 + 2] = data[i * 4 + 2];
  }
  return new RawImage(rgb, width, height, 3);
}

function detectActiveCropRect(rgba, width, height) {
  const full = { x: 0, y: 0, w: width, h: height };
  if (width < 48 || height < 48) return { rect: full, croppedEyepiece: false };
  const cw = Math.max(4, Math.floor(width * 0.12));
  const ch = Math.max(4, Math.floor(height * 0.12));
  const regionMean = (x0, y0, rw, rh) => {
    let sum = 0, cnt = 0;
    const sx = Math.max(1, Math.floor(rw / 24)), sy = Math.max(1, Math.floor(rh / 24));
    for (let y = y0; y < y0 + rh; y += sy) {
      for (let x = x0; x < x0 + rw; x += sx) {
        const off = (y * width + x) * 4;
        sum += luma(rgba[off], rgba[off + 1], rgba[off + 2]);
        cnt++;
      }
    }
    return cnt > 0 ? sum / cnt : 0;
  };
  const cTL = regionMean(0, 0, cw, ch);
  const cTR = regionMean(width - cw, 0, cw, ch);
  const cBL = regionMean(0, height - ch, cw, ch);
  const cBR = regionMean(width - cw, height - ch, cw, ch);
  const cornerMax = Math.max(cTL, cTR, cBL, cBR);
  const cornerMean = (cTL + cTR + cBL + cBR) / 4;
  const centerMean = regionMean(Math.floor(width * 0.32), Math.floor(height * 0.32), Math.floor(width * 0.36), Math.floor(height * 0.36));

  if (cornerMean < 26 && cornerMax < 42 && centerMean > cornerMean + 20) {
    const thresh = Math.max(16, cornerMean + 15);
    let minX = width, maxX = 0, minY = height, maxY = 0, activeCount = 0, sumX = 0, sumY = 0;
    const stride = Math.max(1, Math.floor(Math.min(width, height) / 140));
    for (let y = 0; y < height; y += stride) {
      for (let x = 0; x < width; x += stride) {
        const off = (y * width + x) * 4;
        if (luma(rgba[off], rgba[off + 1], rgba[off + 2]) > thresh) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
          sumX += x; sumY += y; activeCount++;
        }
      }
    }
    if (activeCount > 20 && maxX > minX + 24 && maxY > minY + 24) {
      const bw = maxX - minX, bh = maxY - minY;
      const cx = (minX + maxX) * 0.5 * 0.65 + (sumX / activeCount) * 0.35;
      const cy = (minY + maxY) * 0.5 * 0.65 + (sumY / activeCount) * 0.35;
      const halfSide = Math.floor(Math.min(bw, bh) * 0.37);
      const side = Math.max(Math.floor(Math.min(width, height) * 0.36), halfSide * 2);
      const x = Math.max(0, Math.min(width - side, Math.round(cx - side / 2)));
      const y = Math.max(0, Math.min(height - side, Math.round(cy - side / 2)));
      const w = Math.min(side, width - x), h = Math.min(side, height - y);
      if (w * h < width * height * 0.92 && w >= 40 && h >= 40) return { rect: { x, y, w, h }, croppedEyepiece: true };
    }
  }
  return { rect: full, croppedEyepiece: false };
}

function cropBuf(src, rect) {
  const x0 = Math.max(0, Math.min(src.width - 1, Math.floor(rect.x)));
  const y0 = Math.max(0, Math.min(src.height - 1, Math.floor(rect.y)));
  const w = Math.max(1, Math.min(src.width - x0, Math.floor(rect.w)));
  const h = Math.max(1, Math.min(src.height - y0, Math.floor(rect.h)));
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const s = ((y0 + y) * src.width + x0) * 4;
    out.set(src.data.subarray(s, s + w * 4), y * w * 4);
  }
  return { data: out, width: w, height: h };
}

function rotBuf(src, deg) {
  if (deg === 0) return src;
  const { width, height, data } = src;
  const outW = deg === 90 || deg === 270 ? height : width;
  const outH = deg === 90 || deg === 270 ? width : height;
  const out = new Uint8ClampedArray(outW * outH * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let nx = x, ny = y;
      if (deg === 90) { nx = height - 1 - y; ny = x; }
      else if (deg === 180) { nx = width - 1 - x; ny = height - 1 - y; }
      else if (deg === 270) { nx = y; ny = width - 1 - x; }
      const s = (y * width + x) * 4, d = (ny * outW + nx) * 4;
      out[d] = data[s]; out[d + 1] = data[s + 1]; out[d + 2] = data[s + 2]; out[d + 3] = 255;
    }
  }
  return { data: out, width: outW, height: outH };
}

function diagnoseExp(buf) {
  const hist = new Uint32Array(256);
  let total = 0, brightClip = 0;
  for (let i = 0; i < buf.data.length; i += 4) {
    const y = Math.max(0, Math.min(255, Math.round(luma(buf.data[i], buf.data[i + 1], buf.data[i + 2]))));
    hist[y]++; if (y >= 242) brightClip++; total++;
  }
  const pct = (p) => { let a = 0; for (let v = 0; v < 256; v++) { a += hist[v]; if (a >= total * p) return v; } return 255; };
  const p02 = pct(0.02), p10 = pct(0.1), p50 = pct(0.5), p90 = pct(0.9), p98 = pct(0.98);
  let diag = "balanced";
  if (p50 < 52 || p90 < 105) diag = "severe_underexposed";
  else if (p50 < 78) diag = "underexposed";
  else if (p50 > 202 || brightClip / Math.max(1, total) > 0.28) diag = "severe_overexposed";
  else if (p50 > 176) diag = "overexposed";
  else if (p90 - p10 < 58) diag = "low_contrast";
  return { diag, p02, p10, p50, p90, p98, needsBracket: diag !== "balanced" };
}

function normalizePhoto(src, rep, targetMedian = 122, localGain = 0.34) {
  const { width, height, data } = src;
  const nPx = width * height;
  const yOrig = new Float32Array(nPx), yCorr = new Float32Array(nPx);
  const lo = Math.max(0, rep.p02), hi = Math.min(255, Math.max(lo + 18, rep.p98)), span = hi - lo;
  const stretchAlpha = rep.diag === "balanced" ? 0.35 : 0.92;
  const stretchedMed = Math.max(8, Math.min(247, ((rep.p50 - lo) / span) * 242 + 6));
  const blendedMed = rep.p50 * (1 - stretchAlpha) + stretchedMed * stretchAlpha;
  const rawGamma = Math.log(targetMedian / 255) / Math.log(Math.max(8, Math.min(247, blendedMed)) / 255);
  const effGamma = 1 + (Math.max(0.42, Math.min(2.45, rawGamma)) - 1) * (rep.diag === "balanced" ? 0.35 : 0.92);
  for (let i = 0; i < nPx; i++) {
    const o = i * 4;
    const y0 = luma(data[o], data[o + 1], data[o + 2]);
    yOrig[i] = y0;
    const ys = Math.max(0, Math.min(255, ((y0 - lo) / span) * 244 + 5));
    const ym = y0 * (1 - stretchAlpha) + ys * stretchAlpha;
    yCorr[i] = 255 * Math.pow(Math.max(0, Math.min(1, ym / 255)), effGamma);
  }
  const G = 8;
  const tSum = new Float32Array(G * G), tCnt = new Uint32Array(G * G);
  for (let y = 0; y < height; y++) {
    const gy = Math.min(G - 1, Math.floor((y * G) / height));
    for (let x = 0; x < width; x++) {
      const gx = Math.min(G - 1, Math.floor((x * G) / width));
      const ti = gy * G + gx;
      tSum[ti] += yCorr[y * width + x]; tCnt[ti]++;
    }
  }
  const tMean = new Float32Array(G * G);
  for (let t = 0; t < G * G; t++) tMean[t] = tCnt[t] ? tSum[t] / tCnt[t] : targetMedian;
  const out = new Uint8ClampedArray(nPx * 4);
  for (let y = 0; y < height; y++) {
    const fy = ((y + 0.5) * G) / height - 0.5;
    const gy0 = Math.max(0, Math.min(G - 1, Math.floor(fy))), gy1 = Math.min(G - 1, gy0 + 1);
    const wy = Math.max(0, Math.min(1, fy - gy0));
    for (let x = 0; x < width; x++) {
      const fx = ((x + 0.5) * G) / width - 0.5;
      const gx0 = Math.max(0, Math.min(G - 1, Math.floor(fx))), gx1 = Math.min(G - 1, gx0 + 1);
      const wx = Math.max(0, Math.min(1, fx - gx0));
      const bg = (tMean[gy0 * G + gx0] * (1 - wx) + tMean[gy0 * G + gx1] * wx) * (1 - wy) +
        (tMean[gy1 * G + gx0] * (1 - wx) + tMean[gy1 * G + gx1] * wx) * wy;
      const idx = y * width + x, yc = yCorr[idx];
      const yf = Math.max(0, Math.min(255, yc + localGain * (yc - bg)));
      const o = idx * 4, r0 = data[o], g0 = data[o + 1], b0 = data[o + 2], y0 = yOrig[idx];
      let rO, gO, bO;
      if (y0 < 6) {
        const l = yf - y0; rO = r0 + l * 0.85; gO = g0 + l * 0.85; bO = b0 + l * 0.85;
      } else {
        const ratio = Math.max(0.18, Math.min(4.8, yf / y0));
        rO = r0 * ratio; gO = g0 * ratio; bO = b0 * ratio;
        const pk = Math.max(rO, gO, bO);
        if (pk > 255) {
          const ds = (255 - yf) / Math.max(1, pk - yf);
          rO = yf + (rO - yf) * ds; gO = yf + (gO - yf) * ds; bO = yf + (bO - yf) * ds;
        }
      }
      out[o] = Math.max(0, Math.min(255, Math.round(rO)));
      out[o + 1] = Math.max(0, Math.min(255, Math.round(gO)));
      out[o + 2] = Math.max(0, Math.min(255, Math.round(bO)));
      out[o + 3] = 255;
    }
  }
  return { data: out, width, height };
}

function autoViews(raw) {
  const { rect, croppedEyepiece } = detectActiveCropRect(raw.data, raw.width, raw.height);
  const active = croppedEyepiece ? cropBuf(raw, rect) : raw;
  const rep = diagnoseExp(active);
  const norm = normalizePhoto(active, rep, 122, rep.diag === "low_contrast" || rep.diag === "severe_overexposed" ? 0.48 : 0.34);
  const views = [
    { buf: norm, w: 1.0 },
    { buf: rotBuf(norm, 90), w: 1.0 },
    { buf: rotBuf(norm, 180), w: 1.0 },
    { buf: rotBuf(norm, 270), w: 1.0 },
  ];
  // 中央 68% 包裹體特寫
  const cw = Math.max(40, Math.round(active.width * 0.68)), ch = Math.max(40, Math.round(active.height * 0.68));
  const cRaw = cropBuf(active, { x: Math.floor((active.width - cw) / 2), y: Math.floor((active.height - ch) / 2), w: cw, h: ch });
  const cNorm = normalizePhoto(cRaw, diagnoseExp(cRaw), 124, 0.46);
  views.push({ buf: cNorm, w: 0.96 }, { buf: rotBuf(cNorm, 90), w: 0.96 });
  if (rep.needsBracket) {
    const bt = rep.diag.includes("overexposed") ? 88 : rep.diag.includes("underexposed") ? 152 : 118;
    const br = normalizePhoto(active, rep, bt, 0.55);
    views.push({ buf: br, w: 0.97 }, { buf: rotBuf(br, 90), w: 0.97 });
  }
  return { rep, croppedEyepiece, views };
}

// 5 種極端惡劣實拍模擬器
function tortureImage(raw, mode) {
  const { width, height, data } = raw;
  const out = new Uint8ClampedArray(data.length);
  if (mode === "overexposed") {
    for (let i = 0; i < data.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        const v = 255 * Math.pow(data[i + c] / 255, 0.42) + 55;
        out[i + c] = Math.max(0, Math.min(255, Math.round(v)));
      }
      out[i + 3] = 255;
    }
    return { data: out, width, height };
  }
  if (mode === "underexposed") {
    for (let i = 0; i < data.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        const v = 255 * Math.pow(data[i + c] / 255, 2.45) - 25;
        out[i + c] = Math.max(0, Math.min(255, Math.round(v)));
      }
      out[i + 3] = 255;
    }
    return { data: out, width, height };
  }
  if (mode === "eyepiece_rot90") {
    const cx = width / 2, cy = height / 2, rad = Math.min(width, height) * 0.40;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const o = (y * width + x) * 4;
        const d = Math.hypot(x - cx, y - cy);
        const vig = d > rad ? 0 : d > rad * 0.85 ? (rad - d) / (rad * 0.15) : 1;
        out[o] = Math.round(data[o] * vig);
        out[o + 1] = Math.round(data[o + 1] * vig);
        out[o + 2] = Math.round(data[o + 2] * vig);
        out[o + 3] = 255;
      }
    }
    return rotBuf({ data: out, width, height }, 90);
  }
  if (mode === "haze_warm_cast") {
    for (let i = 0; i < data.length; i += 4) {
      out[i] = Math.max(0, Math.min(255, Math.round(data[i] * 0.52 + 88)));
      out[i + 1] = Math.max(0, Math.min(255, Math.round(data[i + 1] * 0.50 + 76)));
      out[i + 2] = Math.max(0, Math.min(255, Math.round(data[i + 2] * 0.45 + 48)));
      out[i + 3] = 255;
    }
    return { data: out, width, height };
  }
  // nightmare: overexposed + eyepiece + rot270
  const ov = tortureImage(raw, "overexposed");
  const ey = tortureImage(ov, "eyepiece_rot90");
  return rotBuf(ey, 180); // 90+180 = 270
}

// =========================================================================
// 建立 520 張跨六大實驗室、有明確處理標註之分層基準集（快速公平比較 3 大視覺骨幹！）
// =========================================================================
function coarseStatus(tag) {
  if (tag === "natural_unheated") return "natural_unheated";
  if (tag === "heated" || tag === "heated_flux") return "heated";
  if (tag === "synthetic") return "synthetic";
  if (tag === "unspecified") return "unspecified";
  return "filled_diffused_treated";
}
function normOrig(o) {
  const s = (o || "").toLowerCase();
  for (const [k, re] of [
    ["Mogok", /mogok/], ["MongHsu", /mong hsu/], ["Myanmar", /myanmar|burma/],
    ["Mozambique", /mozambique/], ["Kashmir", /kashmir/], ["SriLanka", /sri lanka|ceylon/],
    ["Madagascar", /madagascar/], ["Colombia", /colombia/], ["Zambia", /zambia/],
    ["Brazil", /brazil/], ["Vietnam", /vietnam/], ["Tanzania", /tanzania|mahenge/],
    ["Thailand", /thailand|cambodia/], ["Australia", /australia/], ["Afghanistan", /afghanistan/],
  ]) if (re.test(s)) return k;
  return "";
}

// 嚴格挑選有明確狀態標註之分層樣本（每類均衡覆蓋 6 大實驗室與鑽石/祖母綠/紅藍寶/尖晶/翡翠）
const buckets = {};
for (let i = 0; i < master.length; i++) {
  if (master[i].statusTag === "unspecified") continue;
  const k = `${master[i].gemCategory}:${coarseStatus(master[i].statusTag)}`;
  if (!buckets[k]) buckets[k] = [];
  buckets[k].push(i);
}
const subsetIndices = [];
const bKeys = Object.keys(buckets).sort();
let r = 0;
while (subsetIndices.length < 480 && r < 40) {
  for (const bk of bKeys) {
    if (r < buckets[bk].length) {
      subsetIndices.push(buckets[bk][r]);
      if (subsetIndices.length >= 480) break;
    }
  }
  r++;
}
const subset = subsetIndices.map((idx) => master[idx]);
console.log(`Stratified bake-off subset: ${subset.length} labeled real samples across ${bKeys.length} gem×status strata.`);

function l2(v) {
  let n = 0; for (let i = 0; i < v.length; i++) n += v[i] * v[i];
  n = Math.sqrt(n) || 1;
  const o = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) o[i] = v[i] / n;
  return o;
}

/** 一次推論同時抽出 CLS、MeanPatch、與 Salient-GeM Patch（突顯局部微小包裹體！） */
function parseDinov2Tokens(out, numRegisters = 0) {
  const data = out.data;
  const nTokens = out.dims[1];
  const D = out.dims[2];
  const patchStart = 1 + numRegisters;
  const patchCount = Math.max(1, nTokens - patchStart);

  const cls = new Float32Array(D);
  for (let d = 0; d < D; d++) cls[d] = data[d];

  const meanP = new Float32Array(D);
  // 同時計算每個 patch 的 L2 norm，對顯著度較高的局部包裹體 patch 給予更高權重（Salient Patch Pooling）
  const pNorms = new Float32Array(patchCount);
  let meanNorm = 0;
  for (let p = 0; p < patchCount; p++) {
    const off = (patchStart + p) * D;
    let s2 = 0;
    for (let d = 0; d < D; d++) {
      const v = data[off + d];
      meanP[d] += v;
      s2 += v * v;
    }
    const pn = Math.sqrt(s2);
    pNorms[p] = pn;
    meanNorm += pn;
  }
  meanNorm /= patchCount;
  for (let d = 0; d < D; d++) meanP[d] /= patchCount;

  // 局部差異突顯池化（計算各 patch 與平均背景之殘差距離，高殘差＝微小晶體/氣泡/絲狀包裹體！）
  const salientP = new Float32Array(D);
  let wSum = 0;
  for (let p = 0; p < patchCount; p++) {
    const off = (patchStart + p) * D;
    let dist2 = 0;
    for (let d = 0; d < D; d++) {
      const diff = data[off + d] - meanP[d];
      dist2 += diff * diff;
    }
    const w = Math.pow(Math.sqrt(dist2) + 1e-4, 2.0);
    wSum += w;
    for (let d = 0; d < D; d++) salientP[d] += data[off + d] * w;
  }
  for (let d = 0; d < D; d++) salientP[d] /= wSum || 1;

  return { cls: l2(cls), meanP: l2(meanP), salientP: l2(salientP), D };
}

function combineAndTransform(clsList, meanList, salList, D, wCls, wMean, wSal, doCenter, cslsLambda) {
  const N = clsList.length;
  const mat = new Float32Array(N * D);
  const meanVec = new Float32Array(D);

  for (let i = 0; i < N; i++) {
    const off = i * D;
    let norm = 0;
    for (let d = 0; d < D; d++) {
      const v = clsList[i][d] * wCls + meanList[i][d] * wMean + salList[i][d] * wSal;
      mat[off + d] = v;
      norm += v * v;
    }
    norm = Math.sqrt(norm) || 1;
    for (let d = 0; d < D; d++) {
      mat[off + d] /= norm;
      meanVec[d] += mat[off + d];
    }
  }
  for (let d = 0; d < D; d++) meanVec[d] /= N;

  if (doCenter) {
    for (let i = 0; i < N; i++) {
      const off = i * D;
      let norm = 0;
      for (let d = 0; d < D; d++) {
        const v = mat[off + d] - meanVec[d];
        mat[off + d] = v;
        norm += v * v;
      }
      norm = Math.sqrt(norm) || 1;
      for (let d = 0; d < D; d++) mat[off + d] /= norm;
    }
  }

  // 計算每個樣本的 Top-10 鄰居平均相似度 r10（供 CSLS 抑制樞紐圖！）
  const r10 = new Float32Array(N);
  if (cslsLambda > 0) {
    for (let i = 0; i < N; i++) {
      const offI = i * D;
      const sims = [];
      for (let j = 0; j < N; j++) {
        if (i === j) continue;
        const offJ = j * D;
        let dot = 0;
        for (let d = 0; d < D; d++) dot += mat[offI + d] * mat[offJ + d];
        sims.push(dot);
      }
      sims.sort((a, b) => b - a);
      let s = 0;
      const k = Math.min(10, sims.length);
      for (let t = 0; t < k; t++) s += sims[t];
      r10[i] = s / k;
    }
  }

  return { mat, meanVec, r10 };
}

function evalLOO(subsetItems, mat, r10, D, cslsLambda) {
  const N = subsetItems.length;
  let gem1 = 0, gem3 = 0, st1 = 0, stVote = 0, st5 = 0, oTot = 0, o1 = 0, o3 = 0;

  for (let i = 0; i < N; i++) {
    const q = subsetItems[i];
    const offI = i * D;
    const allScores = [];
    const scopedScores = [];

    for (let j = 0; j < N; j++) {
      if (i === j) continue;
      const offJ = j * D;
      let dot = 0;
      for (let d = 0; d < D; d++) dot += mat[offI + d] * mat[offJ + d];
      const sc = cslsLambda > 0 ? dot - cslsLambda * r10[j] : dot;
      allScores.push({ j, sc, dot });
      if (subsetItems[j].gemCategory === q.gemCategory) scopedScores.push({ j, sc, dot });
    }
    allScores.sort((a, b) => b.sc - a.sc);
    scopedScores.sort((a, b) => b.sc - a.sc);

    if (allScores[0] && subsetItems[allScores[0].j].gemCategory === q.gemCategory) gem1++;
    if (allScores.slice(0, 3).some((x) => subsetItems[x.j].gemCategory === q.gemCategory)) gem3++;

    const ts = coarseStatus(q.statusTag);
    const top5 = scopedScores.slice(0, 5);
    if (top5[0] && coarseStatus(subsetItems[top5[0].j].statusTag) === ts) st1++;
    if (top5.some((x) => coarseStatus(subsetItems[x.j].statusTag) === ts)) st5++;
    const vote = {};
    for (const x of top5) {
      const st = coarseStatus(subsetItems[x.j].statusTag);
      const w = Math.exp(Math.max(-2, x.sc) * 8);
      vote[st] = (vote[st] || 0) + w;
    }
    const win = Object.entries(vote).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (win === ts) stVote++;

    const to = normOrig(q.origin);
    if (to) {
      oTot++;
      if (top5[0] && normOrig(subsetItems[top5[0].j].origin) === to) o1++;
      if (top5.slice(0, 3).some((x) => normOrig(subsetItems[x.j].origin) === to)) o3++;
    }
  }

  const pct = (a, b) => Number(((a / Math.max(1, b)) * 100).toFixed(1));
  const comp = (gem1 / N) * 0.2 + (stVote / N) * 0.5 + (o3 / Math.max(1, oTot)) * 0.3;
  return {
    gem1: pct(gem1, N), gem3: pct(gem3, N),
    st1: pct(st1, N), stVote: pct(stVote, N), st5: pct(st5, N),
    o1: pct(o1, oTot), o3: pct(o3, oTot), oTot,
    composite: Number((comp * 100).toFixed(2)),
  };
}

env.allowLocalModels = false;

const MODELS = [
  { name: "dinov2-small (舊版基準 23MB)", id: "Xenova/dinov2-small", regs: 0 },
  { name: "dinov2-reg-small (23MB)", id: "onnx-community/dinov2-with-registers-small", regs: 4 },
  { name: "dinov2-reg-base (87MB 768D)", id: "onnx-community/dinov2-with-registers-base", regs: 4 },
];

const modelBestStore = [];

for (const m of MODELS) {
  console.log(`\n==================================================================`);
  console.log(`Loading ${m.name} (${m.id})...`);
  const t0 = Date.now();
  const extractor = await pipeline("image-feature-extraction", m.id, { dtype: "q8" });
  const clsList = [], meanList = [], salList = [];
  let D = 384;
  for (let i = 0; i < subset.length; i++) {
    const out = await extractor(subset[i].localPath);
    const parsed = parseDinov2Tokens(out, m.regs);
    D = parsed.D;
    clsList.push(parsed.cls);
    meanList.push(parsed.meanP);
    salList.push(parsed.salientP);
  }
  const rate = (subset.length / ((Date.now() - t0) / 1000)).toFixed(1);
  console.log(`Embedded ${subset.length} images (D=${D}) @ ${rate} img/s`);

  const variants = [
    { tag: "A: 0.35CLS+0.65Mean (RawCos)", wC: 0.35, wM: 0.65, wS: 0.0, center: false, csls: 0 },
    { tag: "B: 0.35CLS+0.65Mean + Center", wC: 0.35, wM: 0.65, wS: 0.0, center: true, csls: 0 },
    { tag: "C: 0.25CLS+0.45Mean+0.30Salient + Center", wC: 0.25, wM: 0.45, wS: 0.30, center: true, csls: 0 },
    { tag: "D: 0.25CLS+0.45Mean+0.30Salient + Center + CSLS(0.35)", wC: 0.25, wM: 0.45, wS: 0.30, center: true, csls: 0.35 },
    { tag: "E: 0.35CLS+0.65Mean + Center + CSLS(0.35)", wC: 0.35, wM: 0.65, wS: 0.0, center: true, csls: 0.35 },
  ];

  let bestForModel = null;
  for (const v of variants) {
    const { mat, meanVec, r10 } = combineAndTransform(clsList, meanList, salList, D, v.wC, v.wM, v.wS, v.center, v.csls);
    const res = evalLOO(subset, mat, r10, D, v.csls);
    console.log(
      `  ${v.tag.padEnd(55)} | 寶石T1:${res.gem1}% T3:${res.gem3}% | 處理T1:${res.st1}% Vote5:${res.stVote}% T5:${res.st5}% | 產地T3:${res.o3}% | 綜合:${res.composite}`
    );
    if (!bestForModel || res.composite > bestForModel.res.composite) {
      bestForModel = { model: m, variant: v, res, extractor, mat, meanVec, r10, D };
    }
  }
  modelBestStore.push(bestForModel);
}

modelBestStore.sort((a, b) => b.res.composite - a.res.composite);
const WINNER = modelBestStore[0];
console.log(`\n>>> 實驗 1 冠軍：${WINNER.model.name} + ${WINNER.variant.tag} (綜合 ${WINNER.res.composite}) <<<`);

// =========================================================================
// 實驗 2：極端惡劣實拍拷打盲測（50 題：舊版裸圖直推 vs 新版護色自動曝光＋目鏡裁切＋多尺度包圍！）
// =========================================================================
console.log(`\n==================================================================`);
console.log(`實驗 2：50 題極端曝光／目鏡黑圈／色偏拷打盲測（冠軍模型 ${WINNER.model.name}）`);
const modes = ["overexposed", "underexposed", "eyepiece_rot90", "haze_warm_cast", "nightmare_over_eye_270"];
const tortureQs = [];
for (let k = 0; k < 50; k++) {
  const si = Math.floor((k * subset.length) / 50);
  tortureQs.push({ si, mode: modes[k % modes.length] });
}

function makeQueryVec(out, cfg, meanVec) {
  const { cls, meanP, salientP, D } = parseDinov2Tokens(out, WINNER.model.regs);
  const v = new Float32Array(D);
  let n = 0;
  for (let d = 0; d < D; d++) {
    v[d] = cls[d] * cfg.wC + meanP[d] * cfg.wM + salientP[d] * cfg.wS;
    n += v[d] * v[d];
  }
  n = Math.sqrt(n) || 1;
  for (let d = 0; d < D; d++) v[d] /= n;
  if (cfg.center) {
    let n2 = 0;
    for (let d = 0; d < D; d++) { v[d] -= meanVec[d]; n2 += v[d] * v[d]; }
    n2 = Math.sqrt(n2) || 1;
    for (let d = 0; d < D; d++) v[d] /= n2;
  }
  return v;
}

function rankGallery(qVecs, weights) {
  const N = subset.length, D = WINNER.D, mat = WINNER.mat, r10 = WINNER.r10, lam = WINNER.variant.csls;
  const scores = [];
  for (let j = 0; j < N; j++) {
    const off = j * D;
    let best1 = -9, best2 = -9;
    for (let vi = 0; vi < qVecs.length; vi++) {
      let dot = 0;
      const qv = qVecs[vi];
      for (let d = 0; d < D; d++) dot += qv[d] * mat[off + d];
      const sc = (lam > 0 ? dot - lam * r10[j] : dot) * weights[vi];
      if (sc > best1) { best2 = best1; best1 = sc; }
      else if (sc > best2) { best2 = sc; }
    }
    const agg = qVecs.length > 1 ? best1 * 0.72 + best2 * 0.28 : best1;
    scores.push({ j, sc: agg });
  }
  scores.sort((a, b) => b.sc - a.sc);
  return scores;
}

const byMode = {};
for (const md of modes) byMode[md] = { n: 0, oldSelf1: 0, newSelf1: 0, oldLooVote: 0, newLooVote: 0 };

for (let qi = 0; qi < tortureQs.length; qi++) {
  const { si, mode } = tortureQs[qi];
  const item = subset[si];
  const origRawImg = await RawImage.read(item.localPath);
  const rawRgba = rawImageToRgba(origRawImg);
  const badBuf = tortureImage(rawRgba, mode);

  // OLD pipeline：直接 4 角度裸圖（無曝光校正、無目鏡裁切、無包圍曝光）
  const oldVecs = [];
  for (const deg of [0, 90, 180, 270]) {
    const rImg = rgbaToRawImage(rotBuf(badBuf, deg));
    oldVecs.push(makeQueryVec(await WINNER.extractor(rImg), WINNER.variant, WINNER.meanVec));
  }
  const oldRanked = rankGallery(oldVecs, [1, 1, 1, 1]);

  // NEW pipeline：自動目鏡裁切 ＋ 護色自動曝光校正 ＋ 中央特寫 ＋ 雙曝光包圍！
  const { views } = autoViews(badBuf);
  const newVecs = [];
  const newWs = [];
  for (const vw of views) {
    newVecs.push(makeQueryVec(await WINNER.extractor(rgbaToRawImage(vw.buf)), WINNER.variant, WINNER.meanVec));
    newWs.push(vw.w);
  }
  const newRanked = rankGallery(newVecs, newWs);

  const checkLooVote = (ranked) => {
    const scoped = ranked.filter((x) => x.j !== si && subset[x.j].gemCategory === item.gemCategory).slice(0, 5);
    const vote = {};
    for (const x of scoped) {
      const st = coarseStatus(subset[x.j].statusTag);
      vote[st] = (vote[st] || 0) + Math.exp(Math.max(-2, x.sc) * 8);
    }
    const win = Object.entries(vote).sort((a, b) => b[1] - a[1])[0]?.[0];
    return win === coarseStatus(item.statusTag);
  };

  const st = byMode[mode];
  st.n++;
  if (oldRanked[0].j === si) st.oldSelf1++;
  if (newRanked[0].j === si) st.newSelf1++;
  if (checkLooVote(oldRanked)) st.oldLooVote++;
  if (checkLooVote(newRanked)) st.newLooVote++;
}

let totN = 0, oS = 0, nS = 0, oL = 0, nL = 0;
console.log("\n極端實拍干擾項目                | 找回原石Top1 (舊 -> 新) | 排己未知石處理判對 (舊 -> 新)");
console.log("---------------------------------------------------------------------------------------------");
for (const md of modes) {
  const s = byMode[md];
  totN += s.n; oS += s.oldSelf1; nS += s.newSelf1; oL += s.oldLooVote; nL += s.newLooVote;
  console.log(
    `${md.padEnd(31)} | ${String(s.oldSelf1).padStart(2)}/${s.n} (${((s.oldSelf1 / s.n) * 100).toFixed(0)}%) -> ${String(s.newSelf1).padStart(2)}/${s.n} (${((s.newSelf1 / s.n) * 100).toFixed(0)}%) | ${String(s.oldLooVote).padStart(2)}/${s.n} (${((s.oldLooVote / s.n) * 100).toFixed(0)}%) -> ${String(s.newLooVote).padStart(2)}/${s.n} (${((s.newLooVote / s.n) * 100).toFixed(0)}%)`
  );
}
console.log("---------------------------------------------------------------------------------------------");
console.log(
  `全部 50 題極端拷打總計          | ${oS}/${totN} (${((oS / totN) * 100).toFixed(1)}%) -> ${nS}/${totN} (${((nS / totN) * 100).toFixed(1)}%) | ${oL}/${totN} (${((oL / totN) * 100).toFixed(1)}%) -> ${nL}/${totN} (${((nL / totN) * 100).toFixed(1)}%)`
);
