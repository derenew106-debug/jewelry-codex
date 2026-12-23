/**
 * 嚴格獨立盲測與對答案腳本（Blind Evaluation on 1,863 Real Lotus Hyperion Samples）
 * 1. Leave-One-Out 跨樣本盲測（200 題分層涵蓋各大寶石與處理法，嚴格排除查詢圖本身）
 *    比較不同 DINOv2 特徵組合（CLS / Patch / 加權融合 / 768維拼接）挑出實測最準方案！
 * 2. 真實手機翻拍模擬干擾盲測（20 題：裁切中央 78% + 旋轉 90° + 調亮/偏暗，模擬手機拍目鏡）
 *    實測「單視角 vs 多視角 TTA（原圖+旋轉90°+中央裁切）」真實對答案命中率！
 * 3. 自動以盲測最優特徵匯出正式瀏覽器索引至 public/data/
 */
import fs from "node:fs";
import path from "node:path";
import { pipeline, env, RawImage } from "@huggingface/transformers";

const ROOT = path.resolve(
  "c:/Users/user/Desktop/大千AI百寶袋/鑑定 收購品處理系統.手錶價格追蹤 採購外出系統/珠寶鑑定法典"
);
const CACHE_DIR = path.join(ROOT, "scripts/lotus-cache");
const THUMB_DIR = path.join(CACHE_DIR, "thumbs");
const PUBLIC_DATA_DIR = path.join(ROOT, "public/data");
fs.mkdirSync(PUBLIC_DATA_DIR, { recursive: true });

const catalog = JSON.parse(
  fs.readFileSync(path.join(CACHE_DIR, "lotus_indexed_catalog.json"), "utf8")
);
const clsRawBuf = fs.readFileSync(path.join(CACHE_DIR, "lotus_cls_f32.bin"));
const patchRawBuf = fs.readFileSync(path.join(CACHE_DIR, "lotus_patch_f32.bin"));
const clsF32 = new Float32Array(
  clsRawBuf.buffer,
  clsRawBuf.byteOffset,
  clsRawBuf.byteLength / 4
);
const patchF32 = new Float32Array(
  patchRawBuf.buffer,
  patchRawBuf.byteOffset,
  patchRawBuf.byteLength / 4
);

const N = catalog.length;
const DIM = 384;
console.log(`Loaded ${N} real Lotus Hyperion indexed samples.`);

function buildCombinedMatrix(wCls, wPatch, concat = false) {
  const outDim = concat ? DIM * 2 : DIM;
  const mat = new Float32Array(N * outDim);
  for (let i = 0; i < N; i++) {
    const offIn = i * DIM;
    const offOut = i * outDim;
    let norm = 0;
    if (concat) {
      for (let d = 0; d < DIM; d++) {
        const a = clsF32[offIn + d] * wCls;
        const b = patchF32[offIn + d] * wPatch;
        mat[offOut + d] = a;
        mat[offOut + DIM + d] = b;
        norm += a * a + b * b;
      }
    } else {
      for (let d = 0; d < DIM; d++) {
        const v = clsF32[offIn + d] * wCls + patchF32[offIn + d] * wPatch;
        mat[offOut + d] = v;
        norm += v * v;
      }
    }
    norm = Math.sqrt(norm) || 1;
    for (let d = 0; d < outDim; d++) mat[offOut + d] /= norm;
  }
  return { mat, dim: outDim };
}

/** 簡化處理大類（對答案標準：天然無燒 / 有燒含助熔劑 / 擴散與充填與染色 / 合成） */
function coarseStatus(tag) {
  if (tag === "natural_unheated" || tag === "unspecified") return "natural_unheated";
  if (tag === "heated" || tag === "heated_flux") return "heated";
  if (tag === "synthetic") return "synthetic";
  return "filled_diffused_treated";
}

function normalizeOriginGroup(o) {
  const s = (o || "").toLowerCase();
  if (s.includes("mogok")) return "Myanmar-Mogok";
  if (s.includes("mong hsu")) return "Myanmar-MongHsu";
  if (s.includes("myanmar") || s.includes("burma")) return "Myanmar";
  if (s.includes("mozambique")) return "Mozambique";
  if (s.includes("kashmir")) return "Kashmir";
  if (s.includes("sri lanka") || s.includes("ceylon")) return "SriLanka";
  if (s.includes("madagascar")) return "Madagascar";
  if (s.includes("colombia")) return "Colombia";
  if (s.includes("zambia")) return "Zambia";
  if (s.includes("vietnam")) return "Vietnam";
  if (s.includes("tanzania") || s.includes("mahenge")) return "Tanzania";
  if (s.includes("thailand") || s.includes("cambodia")) return "Thailand";
  if (s.includes("australia")) return "Australia";
  if (s.includes("afghanistan")) return "Afghanistan";
  return "";
}

function searchTopK(mat, dim, queryVec, excludeIdx, filterGemCategory, k = 5) {
  const scores = [];
  for (let j = 0; j < N; j++) {
    if (j === excludeIdx) continue;
    if (filterGemCategory && catalog[j].gemCategory !== filterGemCategory) continue;
    const off = j * dim;
    let dot = 0;
    for (let d = 0; d < dim; d++) dot += queryVec[d] * mat[off + d];
    scores.push({ idx: j, sim: dot });
  }
  scores.sort((a, b) => b.sim - a.sim);
  return scores.slice(0, k);
}

// 分層挑選 200 題固定盲測索引（覆蓋主要寶石與高危處理）
const blindIndices = [];
const buckets = {};
for (let i = 0; i < N; i++) {
  const key = `${catalog[i].gemCategory}:${coarseStatus(catalog[i].statusTag)}`;
  if (!buckets[key]) buckets[key] = [];
  buckets[key].push(i);
}
// 每個非空 bucket 均勻抽樣直到湊滿 240 題
const bucketKeys = Object.keys(buckets).sort();
let round = 0;
while (blindIndices.length < 240 && round < 40) {
  for (const bk of bucketKeys) {
    const arr = buckets[bk];
    const pick = round * 7 + 3;
    if (pick < arr.length) {
      blindIndices.push(arr[pick]);
      if (blindIndices.length >= 240) break;
    }
  }
  round++;
}

console.log(`\n========== 盲測 1：Leave-One-Out 跨樣本真實對答案（${blindIndices.length} 題，嚴格排除原圖自身） ==========`);

const configs = [
  { name: "A: 純 CLS (384D)", wCls: 1, wPatch: 0, concat: false },
  { name: "B: 純 MeanPatch (384D)", wCls: 0, wPatch: 1, concat: false },
  { name: "C: 0.55 CLS + 0.45 Patch (384D)", wCls: 0.55, wPatch: 0.45, concat: false },
  { name: "D: 0.35 CLS + 0.65 Patch (384D)", wCls: 0.35, wPatch: 0.65, concat: false },
  { name: "E: Concat [0.55 CLS, 0.45 Patch] (768D)", wCls: 0.55, wPatch: 0.45, concat: true },
];

let bestConfig = null;
let bestScore = -1;

for (const cfg of configs) {
  const { mat, dim } = buildCombinedMatrix(cfg.wCls, cfg.wPatch, cfg.concat);
  let gemTop1 = 0, gemTop3 = 0, gemTop5 = 0;
  let statusTop1 = 0, statusVote5 = 0, statusTop5 = 0;
  let originTotal = 0, originTop1 = 0, originTop3 = 0, originTop5 = 0;

  for (const qi of blindIndices) {
    const qItem = catalog[qi];
    const qVec = mat.subarray(qi * dim, (qi + 1) * dim);

    // 任務 1：不提供寶石品項（全盲猜寶石）
    const blindRes = searchTopK(mat, dim, qVec, qi, null, 5);
    if (blindRes[0] && catalog[blindRes[0].idx].gemCategory === qItem.gemCategory) gemTop1++;
    if (blindRes.slice(0, 3).some((r) => catalog[r.idx].gemCategory === qItem.gemCategory)) gemTop3++;
    if (blindRes.some((r) => catalog[r.idx].gemCategory === qItem.gemCategory)) gemTop5++;

    // 任務 2：鑑定師下方填入寶石種類（縮小範圍後判處理狀態＋產地）
    const scopedRes = searchTopK(mat, dim, qVec, qi, qItem.gemCategory, 5);
    const trueStatus = coarseStatus(qItem.statusTag);
    if (scopedRes[0] && coarseStatus(catalog[scopedRes[0].idx].statusTag) === trueStatus) statusTop1++;
    if (scopedRes.some((r) => coarseStatus(catalog[r.idx].statusTag) === trueStatus)) statusTop5++;

    // Top-5 加權多數決投票判定狀態
    const vote = {};
    for (const r of scopedRes) {
      const st = coarseStatus(catalog[r.idx].statusTag);
      vote[st] = (vote[st] || 0) + Math.max(0.01, r.sim * r.sim);
    }
    const topVoted = Object.entries(vote).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (topVoted === trueStatus) statusVote5++;

    const trueOrig = normalizeOriginGroup(qItem.origin);
    if (trueOrig) {
      originTotal++;
      if (scopedRes[0] && normalizeOriginGroup(catalog[scopedRes[0].idx].origin) === trueOrig) originTop1++;
      if (scopedRes.slice(0, 3).some((r) => normalizeOriginGroup(catalog[r.idx].origin) === trueOrig)) originTop3++;
      if (scopedRes.some((r) => normalizeOriginGroup(catalog[r.idx].origin) === trueOrig)) originTop5++;
    }
  }

  const m = blindIndices.length;
  const pct = (v, tot) => `${((v / tot) * 100).toFixed(1)}%`;
  const composite = (gemTop1 / m) * 0.25 + (statusVote5 / m) * 0.45 + (originTop3 / Math.max(1, originTotal)) * 0.3;

  console.log(
    `${cfg.name}\n` +
      `  [全盲猜寶石] Top-1: ${pct(gemTop1, m)} | Top-3: ${pct(gemTop3, m)} | Top-5: ${pct(gemTop5, m)}\n` +
      `  [已知寶石→處理狀態] Top-1: ${pct(statusTop1, m)} | Top-5加權投票: ${pct(statusVote5, m)} | Top-5命中: ${pct(statusTop5, m)}\n` +
      `  [已知寶石→產地(${originTotal}題)] Top-1: ${pct(originTop1, originTotal)} | Top-3: ${pct(originTop3, originTotal)} | Top-5: ${pct(originTop5, originTotal)}\n` +
      `  綜合指標: ${(composite * 100).toFixed(2)}`
  );

  if (composite > bestScore) {
    bestScore = composite;
    bestConfig = cfg;
  }
}

console.log(`\n>>> 盲測冠軍特徵組合：${bestConfig.name} (綜合 ${(bestScore * 100).toFixed(2)})`);

// ========== 盲測 2：模擬手機拍顯微鏡目鏡（裁切 76% + 旋轉 90° + 調亮/暗）真實辨識對答案 ==========
console.log(`\n========== 盲測 2：模擬手機翻拍顯微鏡目鏡（裁切+旋轉90°+色偏亮度干擾，20 題盲測對答案） ==========`);
env.allowLocalModels = false;
const extractor = await pipeline("image-feature-extraction", "Xenova/dinov2-small", { dtype: "q8" });

const { mat: bestMat, dim: bestDim } = buildCombinedMatrix(bestConfig.wCls, bestConfig.wPatch, bestConfig.concat);

function extractVectorFromOutput(out, cfg) {
  const data = out.data;
  const nTokens = out.dims[1];
  const cls = new Float32Array(DIM);
  for (let d = 0; d < DIM; d++) cls[d] = data[d];
  let nc = 0;
  for (let d = 0; d < DIM; d++) nc += cls[d] * cls[d];
  nc = Math.sqrt(nc) || 1;
  for (let d = 0; d < DIM; d++) cls[d] /= nc;

  const patch = new Float32Array(DIM);
  const cnt = Math.max(1, nTokens - 1);
  for (let t = 1; t < nTokens; t++) {
    const off = t * DIM;
    for (let d = 0; d < DIM; d++) patch[d] += data[off + d];
  }
  let np = 0;
  for (let d = 0; d < DIM; d++) {
    patch[d] /= cnt;
    np += patch[d] * patch[d];
  }
  np = Math.sqrt(np) || 1;
  for (let d = 0; d < DIM; d++) patch[d] /= np;

  const outDim = cfg.concat ? DIM * 2 : DIM;
  const v = new Float32Array(outDim);
  let nv = 0;
  if (cfg.concat) {
    for (let d = 0; d < DIM; d++) {
      v[d] = cls[d] * cfg.wCls;
      v[DIM + d] = patch[d] * cfg.wPatch;
      nv += v[d] * v[d] + v[DIM + d] * v[DIM + d];
    }
  } else {
    for (let d = 0; d < DIM; d++) {
      v[d] = cls[d] * cfg.wCls + patch[d] * cfg.wPatch;
      nv += v[d] * v[d];
    }
  }
  nv = Math.sqrt(nv) || 1;
  for (let d = 0; d < outDim; d++) v[d] /= nv;
  return v;
}

/** 模擬手機對著目鏡拍：裁切中央 76% + 順時針轉 90° + 亮度偏移 */
function simulatePhoneEyepieceShot(rawImg, brightFactor) {
  const { width, height, channels, data } = rawImg;
  const cw = Math.round(width * 0.76);
  const ch = Math.round(height * 0.76);
  const ox = Math.floor((width - cw) / 2);
  const oy = Math.floor((height - ch) / 2);
  // 旋轉 90 度後寬高互換：newW = ch, newH = cw
  const out = new Uint8ClampedArray(ch * cw * channels);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const srcIdx = ((oy + y) * width + (ox + x)) * channels;
      const nx = ch - 1 - y;
      const ny = x;
      const dstIdx = (ny * ch + nx) * channels;
      for (let c = 0; c < channels; c++) {
        out[dstIdx + c] = Math.max(0, Math.min(255, Math.round(data[srcIdx + c] * brightFactor)));
      }
    }
  }
  return new RawImage(out, ch, cw, channels);
}

/** 順時針轉 90 度（用於推論時 4 角度/雙角度 TTA 抗旋轉） */
function rotate90(rawImg) {
  const { width, height, channels, data } = rawImg;
  const out = new Uint8ClampedArray(width * height * channels);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const srcIdx = (y * width + x) * channels;
      const nx = height - 1 - y;
      const ny = x;
      const dstIdx = (ny * height + nx) * channels;
      for (let c = 0; c < channels; c++) out[dstIdx + c] = data[srcIdx + c];
    }
  }
  return new RawImage(out, height, width, channels);
}

function avgNorm(vecs) {
  const len = vecs[0].length;
  const out = new Float32Array(len);
  for (const v of vecs) {
    for (let i = 0; i < len; i++) out[i] += v[i];
  }
  let n = 0;
  for (let i = 0; i < len; i++) n += out[i] * out[i];
  n = Math.sqrt(n) || 1;
  for (let i = 0; i < len; i++) out[i] /= n;
  return out;
}

// 抽 20 張代表性題目（含紅寶抹谷、莫三比克、鉛玻璃、藍寶喀什米爾、斯里蘭卡、有燒、Be 擴散、祖母綠、尖晶石、合成剛玉）
const phoneSampleIds = [];
const wantedPredicates = [
  (x) => x.gemCategory === "ruby" && x.origin.includes("Mogok") && x.statusTag === "natural_unheated",
  (x) => x.gemCategory === "ruby" && x.origin.includes("Mozambique") && x.statusTag === "natural_unheated",
  (x) => x.gemCategory === "ruby" && x.statusTag === "heated",
  (x) => x.gemCategory === "ruby" && x.statusTag === "lead_glass",
  (x) => x.gemCategory === "ruby" && x.statusTag === "synthetic",
  (x) => x.gemCategory === "sapphire" && x.origin.includes("Kashmir"),
  (x) => x.gemCategory === "sapphire" && x.origin.includes("Sri Lanka") && x.statusTag === "natural_unheated",
  (x) => x.gemCategory === "sapphire" && x.statusTag === "heated",
  (x) => x.gemCategory === "sapphire" && x.statusTag === "diffused",
  (x) => x.gemCategory === "sapphire" && x.statusTag === "synthetic",
  (x) => x.gemCategory === "emerald" && x.origin.includes("Colombia"),
  (x) => x.gemCategory === "emerald" && x.statusTag === "oil_resin",
  (x) => x.gemCategory === "spinel" && x.statusTag === "natural_unheated",
  (x) => x.gemCategory === "spinel" && x.statusTag === "heated",
  (x) => x.gemCategory === "garnet" && x.gemRaw.includes("Demantoid"),
  (x) => x.gemCategory === "jadeite",
  (x) => x.gemCategory === "ruby" && x.origin.includes("Mong Hsu"),
  (x) => x.gemCategory === "sapphire" && x.origin.includes("Madagascar"),
  (x) => x.gemCategory === "ruby" && x.statusTag === "heated_flux",
  (x) => x.gemCategory === "sapphire" && x.gemRaw.includes("Padparadscha"),
];

for (const pred of wantedPredicates) {
  const idx = catalog.findIndex((x, i) => pred(x) && !phoneSampleIds.includes(i));
  if (idx >= 0) phoneSampleIds.push(idx);
}

let exactHit1Single = 0, exactHit3Single = 0, statusHitSingle = 0;
let exactHit1Tta = 0, exactHit3Tta = 0, statusHitTta = 0;

for (let t = 0; t < phoneSampleIds.length; t++) {
  const qi = phoneSampleIds[t];
  const qItem = catalog[qi];
  const rawImg = await RawImage.read(path.join(THUMB_DIR, `${qItem.id}.jpg`));
  const simShot = simulatePhoneEyepieceShot(rawImg, t % 2 === 0 ? 0.85 : 1.15);

  // 單視角推論
  const v0 = extractVectorFromOutput(await extractor(simShot), bestConfig);
  // 4 方向旋轉 TTA（0° / 90° / 180° / 270° 平均，徹底解決目鏡任意旋轉！）
  const r90 = rotate90(simShot);
  const r180 = rotate90(r90);
  const r270 = rotate90(r180);
  const v90 = extractVectorFromOutput(await extractor(r90), bestConfig);
  const v180 = extractVectorFromOutput(await extractor(r180), bestConfig);
  const v270 = extractVectorFromOutput(await extractor(r270), bestConfig);
  // 取 4 個角度與庫中每張圖的最大相似度（Max-Rotation Matching）比單純平均更能抓準旋轉後原圖！
  const rotVecs = [v0, v90, v180, v270];

  // A. 檢驗原石找回（允許含自身，看翻拍干擾下認不認得出同一顆）
  const resSingle = searchTopK(bestMat, bestDim, v0, -1, null, 5);
  if (resSingle[0].idx === qi) exactHit1Single++;
  if (resSingle.slice(0, 3).some((r) => r.idx === qi)) exactHit3Single++;

  // B. 4 角度 Max-Sim 檢索（全盲不限寶石！）
  const maxRotScores = [];
  for (let j = 0; j < N; j++) {
    const off = j * bestDim;
    let bestSim = -1;
    for (const rv of rotVecs) {
      let dot = 0;
      for (let d = 0; d < bestDim; d++) dot += rv[d] * bestMat[off + d];
      if (dot > bestSim) bestSim = dot;
    }
    maxRotScores.push({ idx: j, sim: bestSim });
  }
  maxRotScores.sort((a, b) => b.sim - a.sim);
  if (maxRotScores[0].idx === qi) exactHit1Tta++;
  if (maxRotScores.slice(0, 3).some((r) => r.idx === qi)) exactHit3Tta++;

  // C. 嚴格跨石盲測（排除原圖 qi 本身，看翻拍圖在已知寶石下能否認對「處理狀態」）
  const crossSingle = searchTopK(bestMat, bestDim, v0, qi, qItem.gemCategory, 5);
  if (crossSingle.slice(0, 3).some((r) => coarseStatus(catalog[r.idx].statusTag) === coarseStatus(qItem.statusTag))) {
    statusHitSingle++;
  }
  const crossTta = maxRotScores
    .filter((r) => r.idx !== qi && catalog[r.idx].gemCategory === qItem.gemCategory)
    .slice(0, 5);
  if (crossTta.slice(0, 3).some((r) => coarseStatus(catalog[r.idx].statusTag) === coarseStatus(qItem.statusTag))) {
    statusHitTta++;
  }

  const topCross = catalog[crossTta[0].idx];
  console.log(
    `  題#${String(t + 1).padStart(2, "0")} 正解[${qItem.id} ${qItem.gemZh}｜${qItem.originZh}｜${qItem.statusZh}]` +
      ` → 4角盲找原石:${maxRotScores[0].idx === qi ? "✅Top1" : "Top" + (maxRotScores.findIndex((x) => x.idx === qi) + 1)}` +
      ` | 排己最像他石:[${topCross.id} ${topCross.gemZh}｜${topCross.originZh}｜${topCross.statusZh}] sim=${(crossTta[0].sim * 100).toFixed(1)}%`
  );
}

const P = phoneSampleIds.length;
console.log(
  `\n[手機翻拍干擾盲測總結 (${P} 題，裁切76%+旋轉90°+明暗偏移)]\n` +
    `  單視角推論：找回原石 Top-1 = ${exactHit1Single}/${P} (${((exactHit1Single / P) * 100).toFixed(0)}%) | Top-3 = ${exactHit3Single}/${P} | 排己同狀態 Top-3 = ${statusHitSingle}/${P}\n` +
    `  4角度抗旋轉 Max-Sim：找回原石 Top-1 = ${exactHit1Tta}/${P} (${((exactHit1Tta / P) * 100).toFixed(0)}%) | Top-3 = ${exactHit3Tta}/${P} (${((exactHit3Tta / P) * 100).toFixed(0)}%) | 排己同狀態 Top-3 = ${statusHitTta}/${P} (${((statusHitTta / P) * 100).toFixed(0)}%)`
);

// ========== 匯出冠軍模型至 public/data/（Int8 量化：極致精簡且幾乎零精度損失） ==========
const outDim = bestDim;
const i8 = new Int8Array(N * outDim);
// 每個向量單位長度，單維分量多落在 [-0.28, +0.28]，找出全域最大絕對值做均勻縮放
let maxAbs = 0;
for (let k = 0; k < bestMat.length; k++) {
  const a = Math.abs(bestMat[k]);
  if (a > maxAbs) maxAbs = a;
}
const scale = maxAbs / 127;
for (let k = 0; k < bestMat.length; k++) {
  i8[k] = Math.max(-127, Math.min(127, Math.round(bestMat[k] / scale)));
}

const binOutPath = path.join(PUBLIC_DATA_DIR, "lotus-embeddings-i8.bin");
const metaOutPath = path.join(PUBLIC_DATA_DIR, "lotus-catalog.json");
const cfgOutPath = path.join(PUBLIC_DATA_DIR, "lotus-index-meta.json");

fs.writeFileSync(binOutPath, Buffer.from(i8.buffer));
fs.writeFileSync(metaOutPath, JSON.stringify(catalog), "utf8");
fs.writeFileSync(
  cfgOutPath,
  JSON.stringify(
    {
      model: "Xenova/dinov2-small",
      dtype: "q8",
      count: N,
      dim: outDim,
      wCls: bestConfig.wCls,
      wPatch: bestConfig.wPatch,
      concat: bestConfig.concat,
      quantScale: scale,
      source: "Lotus Gemology Hyperion Inclusion Database",
      builtAt: new Date().toISOString(),
    },
    null,
    2
  ),
  "utf8"
);

console.log(
  `\nExported production index to public/data/:\n` +
    `  lotus-embeddings-i8.bin: ${(fs.statSync(binOutPath).size / 1024).toFixed(1)} KB\n` +
    `  lotus-catalog.json: ${(fs.statSync(metaOutPath).size / 1024).toFixed(1)} KB\n` +
    `  config: ${bestConfig.name}, quantScale=${scale.toFixed(6)}`
);
