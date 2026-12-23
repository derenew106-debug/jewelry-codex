/**
 * 最終全庫 V2 嚴格盲測驗證腳本（直接針對正式 public/data/ 2,466 張 int8 + Mean-Centered + CSLS 索引檔！）
 * 1. 全庫 400 題分層 Leave-One-Out 跨樣本盲測（嚴格排除原圖自身、排除 unspecified 汙染投票）
 * 2. 全庫 50 題極端實拍干擾盲測（舊版無校正裸圖 4 角度 vs 新版 V2 暗場護色混合包圍＋目鏡自動裁切）：
 *    - 嚴重過亮過曝 (overexposed)
 *    - 嚴重過暗暗場 (underexposed)
 *    - 手機目鏡黑圈 + 旋轉 90° (eyepiece_rot90)
 *    - 黃光色偏 + 霧白低對比 (haze_warm_cast)
 *    - 噩夢組合：過亮 + 黑圈 + 旋轉 270° (nightmare_over_eye_270)
 * 3. 六大權威實驗室圖片 Referer 載入抽測
 */
import fs from "node:fs";
import path from "node:path";
import { pipeline, env, RawImage } from "@huggingface/transformers";

const ROOT = path.resolve(
  "c:/Users/user/Desktop/大千AI百寶袋/鑑定 收購品處理系統.手錶價格追蹤 採購外出系統/珠寶鑑定法典"
);
const PUB = path.join(ROOT, "public/data");
const MASTER = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/master-catalog.json"), "utf8"));
const localPathMap = new Map(MASTER.map((m) => [m.id, m.localPath]));

const meta = JSON.parse(fs.readFileSync(path.join(PUB, "lotus-index-meta.json"), "utf8"));
const catalog = JSON.parse(fs.readFileSync(path.join(PUB, "lotus-catalog.json"), "utf8"));
const i8Buf = fs.readFileSync(path.join(PUB, "lotus-embeddings-i8.bin"));
const i8 = new Int8Array(i8Buf.buffer, i8Buf.byteOffset, i8Buf.byteLength);
const r10Buf = fs.readFileSync(path.join(PUB, "lotus-csls-r10.bin"));
const r10 = new Float32Array(r10Buf.buffer, r10Buf.byteOffset, r10Buf.byteLength / 4);

const N = catalog.length;
const D = meta.dim;
const mat = new Float32Array(i8.length);
for (let i = 0; i < i8.length; i++) mat[i] = i8[i] * meta.quantScale;
const meanVec = new Float32Array(meta.meanVec);
const LAM = meta.cslsLambda;

console.log(`=== 載入 V2 正式六大實驗室索引 ===`);
console.log(`模型: ${meta.model} | 張數: ${N} | D=${D} | Centered=${meta.centered} | CSLS=${LAM}`);
console.log(`實驗室分布:`, meta.labCounts);

function coarseStatus(t) {
  if (t === "natural_unheated") return "natural_unheated";
  if (t === "heated" || t === "heated_flux") return "heated";
  if (t === "synthetic") return "synthetic";
  if (t === "unspecified") return "unspecified";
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

// ========== 盲測 1：全庫 400 題分層 LOO（嚴格排己＋僅計具明確處理標註之投票） ==========
const buckets = {};
for (let i = 0; i < N; i++) {
  if (catalog[i].statusTag === "unspecified") continue;
  const k = `${catalog[i].gemCategory}:${coarseStatus(catalog[i].statusTag)}`;
  if (!buckets[k]) buckets[k] = [];
  buckets[k].push(i);
}
const blindIdx = [];
const bKeys = Object.keys(buckets).sort();
let rd = 0;
while (blindIdx.length < 400 && rd < 50) {
  for (const bk of bKeys) {
    const p = rd * 3 + 1;
    if (p < buckets[bk].length) {
      blindIdx.push(buckets[bk][p]);
      if (blindIdx.length >= 400) break;
    }
  }
  rd++;
}

let g1 = 0, g3 = 0, g5 = 0, s1 = 0, sVote = 0, s5 = 0, oTot = 0, o1 = 0, o3 = 0, o5 = 0;
const perGem = {};

for (const qi of blindIdx) {
  const q = catalog[qi];
  const offI = qi * D;
  const allS = [], scS = [];
  for (let j = 0; j < N; j++) {
    if (j === qi) continue;
    const offJ = j * D;
    let dot = 0;
    for (let d = 0; d < D; d++) dot += mat[offI + d] * mat[offJ + d];
    const sc = dot - LAM * r10[j];
    allS.push({ j, sc });
    if (catalog[j].gemCategory === q.gemCategory) scS.push({ j, sc });
  }
  allS.sort((a, b) => b.sc - a.sc);
  scS.sort((a, b) => b.sc - a.sc);

  const hitG3 = allS.slice(0, 3).some((x) => catalog[x.j].gemCategory === q.gemCategory);
  if (allS[0] && catalog[allS[0].j].gemCategory === q.gemCategory) g1++;
  if (hitG3) g3++;
  if (allS.slice(0, 5).some((x) => catalog[x.j].gemCategory === q.gemCategory)) g5++;

  const top6 = scS.slice(0, 6);
  const labeledTop = top6.filter((x) => catalog[x.j].statusTag !== "unspecified");
  const votePool = labeledTop.length > 0 ? labeledTop : top6;
  const ts = coarseStatus(q.statusTag);

  if (votePool[0] && coarseStatus(catalog[votePool[0].j].statusTag) === ts) s1++;
  if (votePool.slice(0, 5).some((x) => coarseStatus(catalog[x.j].statusTag) === ts)) s5++;
  const vote = {};
  for (let r = 0; r < votePool.length; r++) {
    const x = votePool[r];
    const st = coarseStatus(catalog[x.j].statusTag);
    const w = Math.exp(Math.max(-1.5, x.sc) * 7.5) / (1 + r * 0.18);
    vote[st] = (vote[st] || 0) + w;
  }
  const win = Object.entries(vote).sort((a, b) => b[1] - a[1])[0]?.[0];
  const hitSv = win === ts;
  if (hitSv) sVote++;

  if (!perGem[q.gemCategory]) perGem[q.gemCategory] = { n: 0, g3: 0, sv: 0, s5: 0 };
  perGem[q.gemCategory].n++;
  if (hitG3) perGem[q.gemCategory].g3++;
  if (hitSv) perGem[q.gemCategory].sv++;
  if (votePool.slice(0, 5).some((x) => coarseStatus(catalog[x.j].statusTag) === ts)) perGem[q.gemCategory].s5++;

  const to = normOrig(q.origin);
  if (to) {
    oTot++;
    if (top6[0] && normOrig(catalog[top6[0].j].origin) === to) o1++;
    if (top6.slice(0, 3).some((x) => normOrig(catalog[x.j].origin) === to)) o3++;
    if (top6.slice(0, 5).some((x) => normOrig(catalog[x.j].origin) === to)) o5++;
  }
}

const pct = (a, b) => `${((a / Math.max(1, b)) * 100).toFixed(1)}%`;
console.log(`\n========== 盲測 1：全 2,466 張正式 int8 索引 × ${blindIdx.length} 題跨樣本盲測 ==========`);
console.log(`[全盲猜寶石] Top-1: ${pct(g1, blindIdx.length)} | Top-3: ${pct(g3, blindIdx.length)} | Top-5: ${pct(g5, blindIdx.length)}`);
console.log(`[已知寶石→處理狀態] Top-1: ${pct(s1, blindIdx.length)} | 加權投票: ${pct(sVote, blindIdx.length)} | Top-5命中: ${pct(s5, blindIdx.length)}`);
console.log(`[已知寶石→產地(${oTot}題)] Top-1: ${pct(o1, oTot)} | Top-3: ${pct(o3, oTot)} | Top-5: ${pct(o5, oTot)}`);
console.log(`重點品項明細：`);
for (const gm of ["diamond", "emerald", "jadeite", "ruby", "sapphire", "spinel", "tourmaline", "garnet"]) {
  const st = perGem[gm];
  if (st) console.log(`  ${gm.padEnd(11)} (${String(st.n).padStart(2)}題): 盲猜T3=${pct(st.g3, st.n)} | 處理投票=${pct(st.sv, st.n)} | 處理T5=${pct(st.s5, st.n)}`);
}

// ========== 盲測 2：全 2,466 張庫 × 50 題極端曝光／目鏡黑圈／霧白色偏拷打對比（舊裸圖 vs 新 V2 暗場護色包圍） ==========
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
    rgb[i * 3] = buf.data[i * 4]; rgb[i * 3 + 1] = buf.data[i * 4 + 1]; rgb[i * 3 + 2] = buf.data[i * 4 + 2];
  }
  return new RawImage(rgb, buf.width, buf.height, 3);
}
function cropBuf(src, r) {
  const x0 = Math.max(0, Math.min(src.width - 1, Math.floor(r.x))), y0 = Math.max(0, Math.min(src.height - 1, Math.floor(r.y)));
  const w = Math.max(1, Math.min(src.width - x0, Math.floor(r.w))), h = Math.max(1, Math.min(src.height - y0, Math.floor(r.h)));
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) out.set(src.data.subarray(((y0 + y) * src.width + x0) * 4, ((y0 + y) * src.width + x0 + w) * 4), y * w * 4);
  return { data: out, width: w, height: h };
}
function rotBuf(src, deg) {
  if (deg === 0) return src;
  const { width, height, data } = src;
  const outW = deg === 90 || deg === 270 ? height : width, outH = deg === 90 || deg === 270 ? width : height;
  const out = new Uint8ClampedArray(outW * outH * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let nx = x, ny = y;
    if (deg === 90) { nx = height - 1 - y; ny = x; } else if (deg === 180) { nx = width - 1 - x; ny = height - 1 - y; } else if (deg === 270) { nx = y; ny = width - 1 - x; }
    const s = (y * width + x) * 4, d = (ny * outW + nx) * 4;
    out[d] = data[s]; out[d + 1] = data[s + 1]; out[d + 2] = data[s + 2]; out[d + 3] = 255;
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
    for (let y = y0; y < y0 + rh; y += sy) for (let x = x0; x < x0 + rw; x += sx) { const o = (y * width + x) * 4; s += luma(rgba[o], rgba[o + 1], rgba[o + 2]); c++; }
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
      if (luma(rgba[o], rgba[o + 1], rgba[o + 2]) > th) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; sx += x; sy += y; cnt++; }
    }
    if (cnt > 20 && maxX > minX + 24 && maxY > minY + 24) {
      const bw = maxX - minX, bh = maxY - minY;
      const cx = (minX + maxX) * 0.5 * 0.65 + (sx / cnt) * 0.35, cy = (minY + maxY) * 0.5 * 0.65 + (sy / cnt) * 0.35;
      const side = Math.max(Math.floor(Math.min(width, height) * 0.36), Math.floor(Math.min(bw, bh) * 0.72));
      const x = Math.max(0, Math.min(width - side, Math.round(cx - side / 2))), y = Math.max(0, Math.min(height - side, Math.round(cy - side / 2)));
      const w = Math.min(side, width - x), h = Math.min(side, height - y);
      if (w * h < width * height * 0.92 && w >= 40 && h >= 40) return { rect: { x, y, w, h }, cropped: true };
    }
  }
  return { rect: full, cropped: false };
}
function cleanPhotometric(src, mode) {
  const { width, height, data } = src;
  const hist = new Uint32Array(256); let total = 0;
  for (let i = 0; i < data.length; i += 4) { hist[Math.max(0, Math.min(255, Math.round(luma(data[i], data[i + 1], data[i + 2]))))]++; total++; }
  const pct = (p) => { let a = 0; for (let v = 0; v < 256; v++) { a += hist[v]; if (a >= total * p) return v; } return 255; };
  const p01 = pct(0.01), p50 = pct(0.5), p99 = pct(0.99);
  const lo = mode === "darken_recover" ? Math.max(0, p01 - 6) : Math.max(0, p01);
  const hi = Math.min(255, Math.max(lo + 20, p99)), span = hi - lo;
  let gamma = 1.08;
  if (mode === "darken_recover") {
    const medS = Math.max(20, Math.min(245, ((p50 - lo) / span) * 250));
    gamma = Math.max(1.35, Math.min(2.6, Math.log(102 / 255) / Math.log(medS / 255)));
  } else if (mode === "shadow_lift") {
    const medS = Math.max(8, Math.min(230, ((p50 - lo) / span) * 250));
    gamma = Math.max(0.42, Math.min(0.78, Math.log(115 / 255) / Math.log(medS / 255)));
  }
  let rG = 1, gG = 1, bG = 1;
  if (mode === "dehaze_stretch") {
    let rs = 0, gs = 0, bs = 0;
    for (let i = 0; i < data.length; i += 4) { rs += data[i]; gs += data[i + 1]; bs += data[i + 2]; }
    const rm = rs / total + 1, gm = gs / total + 1, bm = bs / total + 1, avg = (rm + gm + bm) / 3;
    rG = 1 + (Math.max(0.75, Math.min(1.35, avg / rm)) - 1) * 0.35;
    gG = 1 + (Math.max(0.75, Math.min(1.35, avg / gm)) - 1) * 0.35;
    bG = 1 + (Math.max(0.75, Math.min(1.35, avg / bm)) - 1) * 0.35;
  }
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const r0 = data[i] * rG, g0 = data[i + 1] * gG, b0 = data[i + 2] * bG, y0 = luma(r0, g0, b0);
    const ys = Math.max(0, Math.min(255, ((y0 - lo) / span) * 252)), yf = 255 * Math.pow(ys / 255, gamma);
    if (y0 < 4) { out[i] = out[i + 1] = out[i + 2] = Math.round(yf); }
    else {
      const rt = Math.max(0.18, Math.min(4.5, yf / y0));
      let rO = r0 * rt, gO = g0 * rt, bO = b0 * rt, pk = Math.max(rO, gO, bO);
      if (pk > 255) { const ds = (255 - yf) / Math.max(1, pk - yf); rO = yf + (rO - yf) * ds; gO = yf + (gO - yf) * ds; bO = yf + (bO - yf) * ds; }
      out[i] = Math.max(0, Math.min(255, Math.round(rO))); out[i + 1] = Math.max(0, Math.min(255, Math.round(gO))); out[i + 2] = Math.max(0, Math.min(255, Math.round(bO)));
    }
    out[i + 3] = 255;
  }
  return { data: out, width, height };
}
function buildV2Views(raw) {
  const { rect, cropped } = detectEyepiece(raw);
  const active = cropped ? cropBuf(raw, rect) : raw;
  const hist = new Uint32Array(256); let total = 0, brightClip = 0;
  for (let i = 0; i < active.data.length; i += 4) {
    const y = Math.max(0, Math.min(255, Math.round(luma(active.data[i], active.data[i + 1], active.data[i + 2]))));
    hist[y]++; if (y >= 242) brightClip++; total++;
  }
  const pct = (p) => { let a = 0; for (let v = 0; v < 256; v++) { a += hist[v]; if (a >= total * p) return v; } return 255; };
  const p02 = pct(0.02), p10 = pct(0.1), p50 = pct(0.5), p90 = pct(0.9), p98 = pct(0.98);
  const isOver = p50 > 165 || brightClip / total > 0.22;
  const isUnder = (p50 < 62 && p90 < 145) || p50 < 38 || p98 < 135;
  const isHazy = p90 - p10 < 72 || p02 > 28;
  const views = [0, 90, 180, 270].map((d) => ({ buf: rotBuf(active, d), w: 1.0 }));
  const corr = isOver ? cleanPhotometric(active, "darken_recover") : isUnder ? cleanPhotometric(active, "shadow_lift") : isHazy ? cleanPhotometric(active, "dehaze_stretch") : null;
  if (corr) {
    for (const d of [0, 90, 180, 270]) views.push({ buf: rotBuf(corr, d), w: 1.0 });
  } else {
    const cw = Math.max(40, Math.round(active.width * 0.72)), ch = Math.max(40, Math.round(active.height * 0.72));
    const ctr = cropBuf(active, { x: Math.floor((active.width - cw) / 2), y: Math.floor((active.height - ch) / 2), w: cw, h: ch });
    views.push({ buf: ctr, w: 0.96 }, { buf: rotBuf(ctr, 90), w: 0.96 });
  }
  return views;
}
function tortureImage(raw, mode) {
  const { width, height, data } = raw;
  const out = new Uint8ClampedArray(data.length);
  if (mode === "overexposed") {
    for (let i = 0; i < data.length; i += 4) { for (let c = 0; c < 3; c++) out[i + c] = Math.max(0, Math.min(255, Math.round(255 * Math.pow(data[i + c] / 255, 0.42) + 55))); out[i + 3] = 255; }
    return { data: out, width, height };
  }
  if (mode === "underexposed") {
    for (let i = 0; i < data.length; i += 4) { for (let c = 0; c < 3; c++) out[i + c] = Math.max(0, Math.min(255, Math.round(255 * Math.pow(data[i + c] / 255, 2.45) - 25))); out[i + 3] = 255; }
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

function l2(v) { let n = 0; for (let i = 0; i < v.length; i++) n += v[i] * v[i]; n = Math.sqrt(n) || 1; const o = new Float32Array(v.length); for (let i = 0; i < v.length; i++) o[i] = v[i] / n; return o; }
function extractCentered(out) {
  const data = out.data, nTokens = out.dims[1], pStart = 1 + (meta.numRegisters || 0), pCnt = Math.max(1, nTokens - pStart);
  const cls = new Float32Array(D); for (let d = 0; d < D; d++) cls[d] = data[d];
  const cn = l2(cls);
  const mp = new Float32Array(D);
  for (let t = pStart; t < nTokens; t++) { const off = t * D; for (let d = 0; d < D; d++) mp[d] += data[off + d]; }
  for (let d = 0; d < D; d++) mp[d] /= pCnt;
  const mn = l2(mp);
  const comb = new Float32Array(D);
  for (let d = 0; d < D; d++) comb[d] = cn[d] * meta.wCls + mn[d] * meta.wPatch;
  const u = l2(comb);
  const c = new Float32Array(D);
  for (let d = 0; d < D; d++) c[d] = u[d] - meanVec[d];
  return l2(c);
}

console.log(`\n========== 盲測 2：全 2,466 張庫 × 50 題極端曝光／目鏡拷打對比（舊裸圖 vs 新 V2 暗場護色） ==========`);
env.allowLocalModels = false;
const extractor = await pipeline("image-feature-extraction", meta.model, { dtype: "q8" });

const modes = ["overexposed", "underexposed", "eyepiece_rot90", "haze_warm_cast", "nightmare_over_eye_270"];
const stats = {};
for (const md of modes) stats[md] = { n: 0, oldS1: 0, v2S1: 0, oldLoo: 0, v2Loo: 0 };

function rankAll(qVecs, ws) {
  const scores = [];
  for (let j = 0; j < N; j++) {
    const off = j * D, hp = LAM * r10[j];
    let best = -9;
    for (let vi = 0; vi < qVecs.length; vi++) {
      let dot = 0; const qv = qVecs[vi];
      for (let d = 0; d < D; d++) dot += qv[d] * mat[off + d];
      const sc = (dot - hp) * ws[vi];
      if (sc > best) best = sc;
    }
    scores.push({ j, sc: best });
  }
  scores.sort((a, b) => b.sc - a.sc);
  return scores;
}

for (let k = 0; k < 50; k++) {
  const qi = blindIdx[Math.floor((k * blindIdx.length) / 50)];
  const item = catalog[qi];
  const mode = modes[k % modes.length];
  const fp = localPathMap.get(item.id);
  const badBuf = tortureImage(rawToRgba(await RawImage.read(fp)), mode);

  const oldVs = [];
  for (const d of [0, 90, 180, 270]) oldVs.push(extractCentered(await extractor(rgbaToRaw(rotBuf(badBuf, d)))));
  const oldR = rankAll(oldVs, [1, 1, 1, 1]);

  const v2Views = buildV2Views(badBuf);
  const v2Vs = [], v2Ws = [];
  for (const vw of v2Views) { v2Vs.push(extractCentered(await extractor(rgbaToRaw(vw.buf)))); v2Ws.push(vw.w); }
  const v2R = rankAll(v2Vs, v2Ws);

  const checkLoo = (ranked) => {
    const sc = ranked.filter((x) => x.j !== qi && catalog[x.j].gemCategory === item.gemCategory && catalog[x.j].statusTag !== "unspecified").slice(0, 6);
    const vote = {};
    for (let r = 0; r < sc.length; r++) {
      const st = coarseStatus(catalog[sc[r].j].statusTag);
      vote[st] = (vote[st] || 0) + Math.exp(Math.max(-1.5, sc[r].sc) * 7.5) / (1 + r * 0.18);
    }
    return Object.entries(vote).sort((a, b) => b[1] - a[1])[0]?.[0] === coarseStatus(item.statusTag);
  };

  const s = stats[mode];
  s.n++;
  if (oldR[0].j === qi) s.oldS1++;
  if (v2R[0].j === qi) s.v2S1++;
  if (checkLoo(oldR)) s.oldLoo++;
  if (checkLoo(v2R)) s.v2Loo++;
}

let tN = 0, oS = 0, nS = 0, oL = 0, nL = 0;
for (const md of modes) {
  const s = stats[md];
  tN += s.n; oS += s.oldS1; nS += s.v2S1; oL += s.oldLoo; nL += s.v2Loo;
  console.log(`  ${md.padEnd(25)} | 找回原石T1: ${s.oldS1}/${s.n} -> ${s.v2S1}/${s.n} (${((s.v2S1 / s.n) * 100).toFixed(0)}%) | 未知石處理判對: ${s.oldLoo}/${s.n} -> ${s.v2Loo}/${s.n} (${((s.v2Loo / s.n) * 100).toFixed(0)}%)`);
}
console.log(`  >>> 全部 50 題極端拷打    | 找回原石T1: ${oS}/${tN} (${pct(oS, tN)}) -> ${nS}/${tN} (${pct(nS, tN)}) | 未知石處理判對: ${oL}/${tN} (${pct(oL, tN)}) -> ${nL}/${tN} (${pct(nL, tN)})`);

console.log(`\n========== 盲測 3：六大實驗室原圖 Referer 載入驗證 ==========`);
for (const lab of Object.keys(meta.labCounts || {})) {
  const sample = catalog.find((c) => c.sourceLab === lab);
  if (!sample) continue;
  try {
    const r = await fetch(sample.thumbUrl, { headers: { "User-Agent": "Mozilla/5.0", Referer: "http://127.0.0.1:3010/" } });
    console.log(`  ${lab.padEnd(16)} | ${sample.id.padEnd(14)} | HTTP ${r.status} | ${r.headers.get("content-type")}`);
  } catch (e) {
    console.log(`  ${lab.padEnd(16)} | ERR: ${e.message}`);
  }
}
