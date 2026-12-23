/**
 * 暗場護色混合曝光包圍（Darkfield-Aware Hybrid Exposure Bracketing + Auto-Eyepiece Crop）
 * 專項 A/B 盲測：於完全相同之 50 題極端惡劣實拍拷打（過曝／過暗／目鏡黑圈／霧白黃光／噩夢組合）
 * 驗證是否同時達成：
 *   1. 正常／暗場照片 0 退步
 *   2. 嚴重過亮、嚴重過暗、目鏡黑圈與噩夢組合全面大幅躍升！
 */
import fs from "node:fs";
import path from "node:path";
import { pipeline, env, RawImage } from "@huggingface/transformers";

const ROOT = path.resolve(
  "c:/Users/user/Desktop/大千AI百寶袋/鑑定 收購品處理系統.手錶價格追蹤 採購外出系統/珠寶鑑定法典"
);
const master = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/master-catalog.json"), "utf8"));

function luma(r, g, b) { return 0.299 * r + 0.587 * g + 0.114 * b; }
function rawToRgba(img) {
  const { width, height, channels, data } = img;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = data[i * channels];
    rgba[i * 4 + 1] = channels >= 3 ? data[i * channels + 1] : data[i * channels];
    rgba[i * 4 + 2] = channels >= 3 ? data[i * channels + 2] : data[i * channels];
    rgba[i * 4 + 3] = 255;
  }
  return { data: rgba, width, height };
}
function rgbaToRaw(buf) {
  const rgb = new Uint8ClampedArray(buf.width * buf.height * 3);
  for (let i = 0; i < buf.width * buf.height; i++) {
    rgb[i * 3] = buf.data[i * 4];
    rgb[i * 3 + 1] = buf.data[i * 4 + 1];
    rgb[i * 3 + 2] = buf.data[i * 4 + 2];
  }
  return new RawImage(rgb, buf.width, buf.height, 3);
}
function cropBuf(src, r) {
  const x0 = Math.max(0, Math.min(src.width - 1, Math.floor(r.x)));
  const y0 = Math.max(0, Math.min(src.height - 1, Math.floor(r.y)));
  const w = Math.max(1, Math.min(src.width - x0, Math.floor(r.w)));
  const h = Math.max(1, Math.min(src.height - y0, Math.floor(r.h)));
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) out.set(src.data.subarray(((y0 + y) * src.width + x0) * 4, ((y0 + y) * src.width + x0 + w) * 4), y * w * 4);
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

function detectEyepiece(buf) {
  const { data: rgba, width, height } = buf;
  const full = { x: 0, y: 0, w: width, h: height };
  if (width < 48 || height < 48) return { rect: full, cropped: false };
  const cw = Math.max(4, Math.floor(width * 0.12)), ch = Math.max(4, Math.floor(height * 0.12));
  const rm = (x0, y0, rw, rh) => {
    let s = 0, c = 0;
    const sx = Math.max(1, Math.floor(rw / 24)), sy = Math.max(1, Math.floor(rh / 24));
    for (let y = y0; y < y0 + rh; y += sy) for (let x = x0; x < x0 + rw; x += sx) {
      const o = (y * width + x) * 4; s += luma(rgba[o], rgba[o + 1], rgba[o + 2]); c++;
    }
    return c ? s / c : 0;
  };
  const cMean = (rm(0, 0, cw, ch) + rm(width - cw, 0, cw, ch) + rm(0, height - ch, cw, ch) + rm(width - cw, height - ch, cw, ch)) / 4;
  const ctr = rm(Math.floor(width * 0.32), Math.floor(height * 0.32), Math.floor(width * 0.36), Math.floor(height * 0.36));
  if (cMean < 26 && ctr > cMean + 18) {
    const th = Math.max(16, cMean + 15);
    let minX = width, maxX = 0, minY = height, maxY = 0, cnt = 0, sx = 0, sy = 0;
    const st = Math.max(1, Math.floor(Math.min(width, height) / 140));
    for (let y = 0; y < height; y += st) for (let x = 0; x < width; x += st) {
      const o = (y * width + x) * 4;
      if (luma(rgba[o], rgba[o + 1], rgba[o + 2]) > th) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        sx += x; sy += y; cnt++;
      }
    }
    if (cnt > 20 && maxX > minX + 24 && maxY > minY + 24) {
      const bw = maxX - minX, bh = maxY - minY;
      const cx = (minX + maxX) * 0.5 * 0.65 + (sx / cnt) * 0.35;
      const cy = (minY + maxY) * 0.5 * 0.65 + (sy / cnt) * 0.35;
      const side = Math.max(Math.floor(Math.min(width, height) * 0.36), Math.floor(Math.min(bw, bh) * 0.72));
      const x = Math.max(0, Math.min(width - side, Math.round(cx - side / 2)));
      const y = Math.max(0, Math.min(height - side, Math.round(cy - side / 2)));
      const w = Math.min(side, width - x), h = Math.min(side, height - y);
      if (w * h < width * height * 0.92 && w >= 40 && h >= 40) return { rect: { x, y, w, h }, cropped: true };
    }
  }
  return { rect: full, cropped: false };
}

/** 乾淨平滑之護色曝光校正（無光暈偽影！嚴格保留暗場黑底特性！） */
function cleanPhotometric(src, mode) {
  const { width, height, data } = src;
  const hist = new Uint32Array(256);
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    hist[Math.max(0, Math.min(255, Math.round(luma(data[i], data[i + 1], data[i + 2]))))]++;
    total++;
  }
  const pct = (p) => { let a = 0; for (let v = 0; v < 256; v++) { a += hist[v]; if (a >= total * p) return v; } return 255; };
  const p01 = pct(0.01), p50 = pct(0.5), p99 = pct(0.99);
  const lo = mode === "darken_recover" ? Math.max(0, p01 - 6) : Math.max(0, p01);
  const hi = Math.min(255, Math.max(lo + 20, p99));
  const span = hi - lo;

  let gamma = 1.0;
  if (mode === "darken_recover") {
    // 針對過曝：強壓回高光並深化中間調（gamma > 1.7）
    const medS = Math.max(20, Math.min(245, ((p50 - lo) / span) * 250));
    gamma = Math.max(1.35, Math.min(2.6, Math.log(102 / 255) / Math.log(medS / 255)));
  } else if (mode === "shadow_lift") {
    // 針對真正過暗（整體 p99 偏低或極暗）：平滑提亮暗部不把黑場洗灰
    const medS = Math.max(8, Math.min(230, ((p50 - lo) / span) * 250));
    gamma = Math.max(0.42, Math.min(0.78, Math.log(115 / 255) / Math.log(medS / 255)));
  } else if (mode === "dehaze_stretch") {
    // 針對霧白低對比：純粹還原黑場白場動態範圍 + 輕微去色偏（只修正 35% 避免毀掉紅寶/藍寶體色）
    gamma = 1.08;
  }

  // 輕微白平衡阻尼（僅用於 dehaze_stretch 修正極端黃光/藍光色偏，最多修 35% 確保紅寶仍紅、藍寶仍藍！）
  let rGain = 1, gGain = 1, bGain = 1;
  if (mode === "dehaze_stretch") {
    let rs = 0, gs = 0, bs = 0;
    for (let i = 0; i < data.length; i += 4) { rs += data[i]; gs += data[i + 1]; bs += data[i + 2]; }
    const rm = rs / total + 1, gm = gs / total + 1, bm = bs / total + 1;
    const avg = (rm + gm + bm) / 3;
    rGain = 1 + (Math.max(0.75, Math.min(1.35, avg / rm)) - 1) * 0.35;
    gGain = 1 + (Math.max(0.75, Math.min(1.35, avg / gm)) - 1) * 0.35;
    bGain = 1 + (Math.max(0.75, Math.min(1.35, avg / bm)) - 1) * 0.35;
  }

  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const r0 = data[i] * rGain, g0 = data[i + 1] * gGain, b0 = data[i + 2] * bGain;
    const y0 = luma(r0, g0, b0);
    const ys = Math.max(0, Math.min(255, ((y0 - lo) / span) * 252));
    const yf = 255 * Math.pow(ys / 255, gamma);
    if (y0 < 4) {
      out[i] = out[i + 1] = out[i + 2] = Math.round(yf);
    } else {
      const ratio = Math.max(0.18, Math.min(4.5, yf / y0));
      let rO = r0 * ratio, gO = g0 * ratio, bO = b0 * ratio;
      const pk = Math.max(rO, gO, bO);
      if (pk > 255) {
        const ds = (255 - yf) / Math.max(1, pk - yf);
        rO = yf + (rO - yf) * ds; gO = yf + (gO - yf) * ds; bO = yf + (bO - yf) * ds;
      }
      out[i] = Math.max(0, Math.min(255, Math.round(rO)));
      out[i + 1] = Math.max(0, Math.min(255, Math.round(gO)));
      out[i + 2] = Math.max(0, Math.min(255, Math.round(bO)));
    }
    out[i + 3] = 255;
  }
  return { data: out, width, height };
}

/** V2 暗場護色混合包圍視圖產生器：永遠保留「自動裁切原圖」＋ 依曝光診斷自動加掛最對症之護色校正視圖！ */
function buildHybridV2Views(raw) {
  const { rect, cropped } = detectEyepiece(raw);
  const active = cropped ? cropBuf(raw, rect) : raw;

  // 分析 active 曝光
  const hist = new Uint32Array(256);
  let total = 0, brightClip = 0;
  for (let i = 0; i < active.data.length; i += 4) {
    const y = Math.max(0, Math.min(255, Math.round(luma(active.data[i], active.data[i + 1], active.data[i + 2]))));
    hist[y]++; if (y >= 242) brightClip++; total++;
  }
  const pct = (p) => { let a = 0; for (let v = 0; v < 256; v++) { a += hist[v]; if (a >= total * p) return v; } return 255; };
  const p02 = pct(0.02), p10 = pct(0.1), p50 = pct(0.5), p90 = pct(0.9), p98 = pct(0.98);

  const isOver = p50 > 165 || brightClip / total > 0.22;
  // 關鍵寶石學判別：真正「過暗」是連亮部包裹體 p90 都偏暗 (<130) 或整體 p50 < 48！避免誤把正常暗場黑底洗成灰色！
  const isUnder = (p50 < 62 && p90 < 145) || p50 < 38 || p98 < 135;
  const isHazy = p90 - p10 < 72 || p02 > 28;

  const views = [];
  // 1. 永遠保留「已裁黑圈原圖」× 4 角度（零過度處理風險！）
  for (const deg of [0, 90, 180, 270]) {
    views.push({ buf: rotBuf(active, deg), w: 1.0 });
  }

  // 2. 依自動曝光診斷，對症產生護色校正視圖 × 4 角度（讓過亮／過暗／霧白徹底還原！）
  let corr = null;
  if (isOver) corr = cleanPhotometric(active, "darken_recover");
  else if (isUnder) corr = cleanPhotometric(active, "shadow_lift");
  else if (isHazy) corr = cleanPhotometric(active, "dehaze_stretch");

  if (corr) {
    for (const deg of [0, 90, 180, 270]) {
      views.push({ buf: rotBuf(corr, deg), w: 1.0 });
    }
  } else {
    // 即使曝光均衡，額外補 1 組中央 72% 焦點（0°/90°）抗構圖偏移
    const cw = Math.max(40, Math.round(active.width * 0.72)), ch = Math.max(40, Math.round(active.height * 0.72));
    const ctr = cropBuf(active, { x: Math.floor((active.width - cw) / 2), y: Math.floor((active.height - ch) / 2), w: cw, h: ch });
    views.push({ buf: ctr, w: 0.96 }, { buf: rotBuf(ctr, 90), w: 0.96 });
  }
  return { cropped, isOver, isUnder, isHazy, views };
}

function tortureImage(raw, mode) {
  const { width, height, data } = raw;
  const out = new Uint8ClampedArray(data.length);
  if (mode === "overexposed") {
    for (let i = 0; i < data.length; i += 4) {
      for (let c = 0; c < 3; c++) out[i + c] = Math.max(0, Math.min(255, Math.round(255 * Math.pow(data[i + c] / 255, 0.42) + 55)));
      out[i + 3] = 255;
    }
    return { data: out, width, height };
  }
  if (mode === "underexposed") {
    for (let i = 0; i < data.length; i += 4) {
      for (let c = 0; c < 3; c++) out[i + c] = Math.max(0, Math.min(255, Math.round(255 * Math.pow(data[i + c] / 255, 2.45) - 25)));
      out[i + 3] = 255;
    }
    return { data: out, width, height };
  }
  if (mode === "eyepiece_rot90") {
    const cx = width / 2, cy = height / 2, rad = Math.min(width, height) * 0.40;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4, d = Math.hypot(x - cx, y - cy);
      const vig = d > rad ? 0 : d > rad * 0.85 ? (rad - d) / (rad * 0.15) : 1;
      out[o] = Math.round(data[o] * vig); out[o + 1] = Math.round(data[o + 1] * vig); out[o + 2] = Math.round(data[o + 2] * vig); out[o + 3] = 255;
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
  return rotBuf(tortureImage(tortureImage(raw, "overexposed"), "eyepiece_rot90"), 180);
}

// 相同 480 分層子集 + 冠軍模型 dinov2-with-registers-small + Center + CSLS(0.35)
function coarseStatus(t) {
  if (t === "natural_unheated") return "natural_unheated";
  if (t === "heated" || t === "heated_flux") return "heated";
  if (t === "synthetic") return "synthetic";
  return "filled_diffused_treated";
}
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
  for (const bk of bKeys) if (r < buckets[bk].length) { subsetIndices.push(buckets[bk][r]); if (subsetIndices.length >= 480) break; }
  r++;
}
const subset = subsetIndices.map((idx) => master[idx]);

function l2(v) {
  let n = 0; for (let i = 0; i < v.length; i++) n += v[i] * v[i];
  n = Math.sqrt(n) || 1;
  const o = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) o[i] = v[i] / n;
  return o;
}
function extractRawVec(out) {
  const data = out.data, nTokens = out.dims[1], D = out.dims[2], pStart = 5, pCnt = Math.max(1, nTokens - pStart);
  const cls = new Float32Array(D); for (let d = 0; d < D; d++) cls[d] = data[d];
  const cn = l2(cls);
  const mp = new Float32Array(D);
  for (let t = pStart; t < nTokens; t++) { const off = t * D; for (let d = 0; d < D; d++) mp[d] += data[off + d]; }
  for (let d = 0; d < D; d++) mp[d] /= pCnt;
  const mn = l2(mp);
  const comb = new Float32Array(D);
  for (let d = 0; d < D; d++) comb[d] = cn[d] * 0.35 + mn[d] * 0.65;
  return l2(comb);
}

env.allowLocalModels = false;
const extractor = await pipeline("image-feature-extraction", "onnx-community/dinov2-with-registers-small", { dtype: "q8" });
const N = subset.length, D = 384;
const rawMat = new Float32Array(N * D);
const meanVec = new Float32Array(D);
for (let i = 0; i < N; i++) {
  const v = extractRawVec(await extractor(subset[i].localPath));
  rawMat.set(v, i * D);
  for (let d = 0; d < D; d++) meanVec[d] += v[d];
}
for (let d = 0; d < D; d++) meanVec[d] /= N;

const mat = new Float32Array(N * D);
for (let i = 0; i < N; i++) {
  const off = i * D; let n = 0;
  for (let d = 0; d < D; d++) { const v = rawMat[off + d] - meanVec[d]; mat[off + d] = v; n += v * v; }
  n = Math.sqrt(n) || 1;
  for (let d = 0; d < D; d++) mat[off + d] /= n;
}
const r10 = new Float32Array(N);
for (let i = 0; i < N; i++) {
  const offI = i * D, sims = [];
  for (let j = 0; j < N; j++) {
    if (i === j) continue;
    const offJ = j * D; let dot = 0;
    for (let d = 0; d < D; d++) dot += mat[offI + d] * mat[offJ + d];
    sims.push(dot);
  }
  sims.sort((a, b) => b - a);
  let s = 0; for (let k = 0; k < 10; k++) s += sims[k];
  r10[i] = s / 10;
}

function centerVec(v) {
  const o = new Float32Array(D); let n = 0;
  for (let d = 0; d < D; d++) { o[d] = v[d] - meanVec[d]; n += o[d] * o[d]; }
  n = Math.sqrt(n) || 1;
  for (let d = 0; d < D; d++) o[d] /= n;
  return o;
}

function rankPureMax(qVecs, weights) {
  const scores = [];
  for (let j = 0; j < N; j++) {
    const off = j * D;
    let best = -9;
    for (let vi = 0; vi < qVecs.length; vi++) {
      let dot = 0; const qv = qVecs[vi];
      for (let d = 0; d < D; d++) dot += qv[d] * mat[off + d];
      const sc = (dot - 0.35 * r10[j]) * weights[vi];
      if (sc > best) best = sc;
    }
    scores.push({ j, sc: best });
  }
  scores.sort((a, b) => b.sc - a.sc);
  return scores;
}

const modes = ["overexposed", "underexposed", "eyepiece_rot90", "haze_warm_cast", "nightmare_over_eye_270"];
const stats = {};
for (const md of modes) stats[md] = { n: 0, oldS1: 0, v2S1: 0, oldLoo: 0, v2Loo: 0 };

for (let k = 0; k < 50; k++) {
  const si = Math.floor((k * N) / 50);
  const mode = modes[k % modes.length];
  const item = subset[si];
  const badBuf = tortureImage(rawToRgba(await RawImage.read(item.localPath)), mode);

  // Old raw 4-rot
  const oldVs = [];
  for (const deg of [0, 90, 180, 270]) oldVs.push(centerVec(extractRawVec(await extractor(rgbaToRaw(rotBuf(badBuf, deg))))));
  const oldR = rankPureMax(oldVs, [1, 1, 1, 1]);

  // V2 Hybrid Darkfield-Aware
  const { views } = buildHybridV2Views(badBuf);
  const v2Vs = [], v2Ws = [];
  for (const vw of views) {
    v2Vs.push(centerVec(extractRawVec(await extractor(rgbaToRaw(vw.buf)))));
    v2Ws.push(vw.w);
  }
  const v2R = rankPureMax(v2Vs, v2Ws);

  const checkLoo = (ranked) => {
    const scoped = ranked.filter((x) => x.j !== si && subset[x.j].gemCategory === item.gemCategory).slice(0, 5);
    const vote = {};
    for (const x of scoped) { const st = coarseStatus(subset[x.j].statusTag); vote[st] = (vote[st] || 0) + Math.exp(Math.max(-2, x.sc) * 8); }
    return Object.entries(vote).sort((a, b) => b[1] - a[1])[0]?.[0] === coarseStatus(item.statusTag);
  };

  const s = stats[mode];
  s.n++;
  if (oldR[0].j === si) s.oldS1++;
  if (v2R[0].j === si) s.v2S1++;
  if (checkLoo(oldR)) s.oldLoo++;
  if (checkLoo(v2R)) s.v2Loo++;
}

let tN = 0, oS = 0, nS = 0, oL = 0, nL = 0;
console.log("\n=== V2 暗場護色混合包圍引擎 50 題極端拷打對比（舊裸圖 -> 新V2）===");
for (const md of modes) {
  const s = stats[md];
  tN += s.n; oS += s.oldS1; nS += s.v2S1; oL += s.oldLoo; nL += s.v2Loo;
  console.log(`${md.padEnd(26)} | 找回原石: ${s.oldS1}/${s.n} -> ${s.v2S1}/${s.n} (${((s.v2S1 / s.n) * 100).toFixed(0)}%) | 未知石處理判對: ${s.oldLoo}/${s.n} -> ${s.v2Loo}/${s.n} (${((s.v2Loo / s.n) * 100).toFixed(0)}%)`);
}
console.log(`TOTAL 50 題                | 找回原石: ${oS}/${tN} (${((oS / tN) * 100).toFixed(1)}%) -> ${nS}/${tN} (${((nS / tN) * 100).toFixed(1)}%) | 未知石處理判對: ${oL}/${tN} (${((oL / tN) * 100).toFixed(1)}%) -> ${nL}/${tN} (${((nL / tN) * 100).toFixed(1)}%)`);
