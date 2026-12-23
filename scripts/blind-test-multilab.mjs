/**
 * Step 4：多權威實驗室合併庫（Lotus Hyperion + AIGS + SSEF + Gem-A）嚴格盲測對答案腳本
 * 1. 全庫分層 Leave-One-Out 跨樣本盲測（300 題，嚴格排除查詢圖本身），分別統計全庫與新增實驗室表現。
 * 2. 專項模擬手機翻拍顯微鏡目鏡干擾盲測（24 題：鎖定鑽石、祖母綠、合成寶石、翡翠、紅藍寶新樣本，
 *    強制施加 中央 76% 裁切 + 旋轉 90° + 明暗偏移，以 4 角度 Max-Sim 實際對答案）。
 * 3. 四大實驗室原圖 Referer 載入抽測（確認前端 <img> 100% 可直讀無破圖）。
 */
import fs from "node:fs";
import path from "node:path";
import { pipeline, env, RawImage } from "@huggingface/transformers";

const ROOT = path.resolve(
  "c:/Users/user/Desktop/大千AI百寶袋/鑑定 收購品處理系統.手錶價格追蹤 採購外出系統/珠寶鑑定法典"
);
const PUBLIC_DATA = path.join(ROOT, "public/data");
const LOTUS_THUMBS = path.join(ROOT, "scripts/lotus-cache/thumbs");
const MULTI_THUMBS = path.join(ROOT, "scripts/multilab-cache/thumbs");

const meta = JSON.parse(fs.readFileSync(path.join(PUBLIC_DATA, "lotus-index-meta.json"), "utf8"));
const catalog = JSON.parse(fs.readFileSync(path.join(PUBLIC_DATA, "lotus-catalog.json"), "utf8"));
const i8Buf = fs.readFileSync(path.join(PUBLIC_DATA, "lotus-embeddings-i8.bin"));
const i8 = new Int8Array(i8Buf.buffer, i8Buf.byteOffset, i8Buf.byteLength);

const N = catalog.length;
const DIM = meta.dim;
const mat = new Float32Array(i8.length);
for (let i = 0; i < i8.length; i++) mat[i] = i8[i] * meta.quantScale;

console.log(`=== 載入統一四大實驗室索引 ===`);
console.log(`總張數: ${N} | 維度: ${DIM} | 權重: ${meta.wCls} CLS + ${meta.wPatch} Patch`);
console.log(`實驗室分布:`, meta.labCounts);
console.log(`寶石分布:`, meta.categoryCounts);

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
  if (s.includes("brazil")) return "Brazil";
  if (s.includes("russia")) return "Russia";
  if (s.includes("vietnam")) return "Vietnam";
  if (s.includes("tanzania") || s.includes("mahenge")) return "Tanzania";
  if (s.includes("thailand") || s.includes("cambodia")) return "Thailand";
  if (s.includes("australia")) return "Australia";
  if (s.includes("afghanistan")) return "Afghanistan";
  return "";
}

function searchTopK(queryVec, excludeIdx, filterGemCategory, k = 5) {
  const scores = [];
  for (let j = 0; j < N; j++) {
    if (j === excludeIdx) continue;
    if (filterGemCategory && catalog[j].gemCategory !== filterGemCategory) continue;
    const off = j * DIM;
    let dot = 0;
    for (let d = 0; d < DIM; d++) dot += queryVec[d] * mat[off + d];
    scores.push({ idx: j, sim: dot });
  }
  scores.sort((a, b) => b.sim - a.sim);
  return scores.slice(0, k);
}

// ========== 盲測 1：全庫 300 題分層 Leave-One-Out 跨樣本盲測 ==========
const buckets = {};
for (let i = 0; i < N; i++) {
  const key = `${catalog[i].sourceLab}:${catalog[i].gemCategory}:${coarseStatus(catalog[i].statusTag)}`;
  if (!buckets[key]) buckets[key] = [];
  buckets[key].push(i);
}
const blindIndices = [];
const bKeys = Object.keys(buckets).sort();
let round = 0;
while (blindIndices.length < 300 && round < 40) {
  for (const bk of bKeys) {
    const arr = buckets[bk];
    const pick = round * 5 + 1;
    if (pick < arr.length) {
      blindIndices.push(arr[pick]);
      if (blindIndices.length >= 300) break;
    }
  }
  round++;
}

let gemTop1 = 0, gemTop3 = 0, gemTop5 = 0;
let statusTop1 = 0, statusVote5 = 0, statusTop5 = 0;
let originTotal = 0, originTop1 = 0, originTop3 = 0, originTop5 = 0;
const perGemStats = {};

for (const qi of blindIndices) {
  const qItem = catalog[qi];
  const qVec = mat.subarray(qi * DIM, (qi + 1) * DIM);

  const blindRes = searchTopK(qVec, qi, null, 5);
  const g1 = blindRes[0] && catalog[blindRes[0].idx].gemCategory === qItem.gemCategory;
  const g3 = blindRes.slice(0, 3).some((r) => catalog[r.idx].gemCategory === qItem.gemCategory);
  const g5 = blindRes.some((r) => catalog[r.idx].gemCategory === qItem.gemCategory);
  if (g1) gemTop1++;
  if (g3) gemTop3++;
  if (g5) gemTop5++;

  const scopedRes = searchTopK(qVec, qi, qItem.gemCategory, 5);
  const trueStatus = coarseStatus(qItem.statusTag);
  const s1 = scopedRes[0] && coarseStatus(catalog[scopedRes[0].idx].statusTag) === trueStatus;
  const s5 = scopedRes.some((r) => coarseStatus(catalog[r.idx].statusTag) === trueStatus);
  if (s1) statusTop1++;
  if (s5) statusTop5++;

  const vote = {};
  for (const r of scopedRes) {
    const st = coarseStatus(catalog[r.idx].statusTag);
    vote[st] = (vote[st] || 0) + Math.max(0.01, r.sim * r.sim);
  }
  const topVoted = Object.entries(vote).sort((a, b) => b[1] - a[1])[0]?.[0];
  const sv = topVoted === trueStatus;
  if (sv) statusVote5++;

  if (!perGemStats[qItem.gemCategory]) perGemStats[qItem.gemCategory] = { n: 0, g3: 0, sv: 0 };
  perGemStats[qItem.gemCategory].n++;
  if (g3) perGemStats[qItem.gemCategory].g3++;
  if (sv) perGemStats[qItem.gemCategory].sv++;

  const trueOrig = normalizeOriginGroup(qItem.origin);
  if (trueOrig) {
    originTotal++;
    if (scopedRes[0] && normalizeOriginGroup(catalog[scopedRes[0].idx].origin) === trueOrig) originTop1++;
    if (scopedRes.slice(0, 3).some((r) => normalizeOriginGroup(catalog[r.idx].origin) === trueOrig)) originTop3++;
    if (scopedRes.some((r) => normalizeOriginGroup(catalog[r.idx].origin) === trueOrig)) originTop5++;
  }
}

const pct = (a, b) => `${((a / Math.max(1, b)) * 100).toFixed(1)}%`;
console.log(`\n========== 盲測 1：全庫 ${blindIndices.length} 題跨樣本 Leave-One-Out 對答案（含真實 int8 量化誤差） ==========`);
console.log(`[全盲猜寶石] Top-1: ${pct(gemTop1, blindIndices.length)} | Top-3: ${pct(gemTop3, blindIndices.length)} | Top-5: ${pct(gemTop5, blindIndices.length)}`);
console.log(`[已知寶石→處理狀態] Top-1: ${pct(statusTop1, blindIndices.length)} | Top-5加權投票: ${pct(statusVote5, blindIndices.length)} | Top-5命中: ${pct(statusTop5, blindIndices.length)}`);
console.log(`[已知寶石→產地(${originTotal}題)] Top-1: ${pct(originTop1, originTotal)} | Top-3: ${pct(originTop3, originTotal)} | Top-5: ${pct(originTop5, originTotal)}`);
console.log(`各重點寶石明細：`);
for (const g of ["diamond", "emerald", "jadeite", "ruby", "sapphire", "spinel"]) {
  const st = perGemStats[g];
  if (st) console.log(`  ${g.padEnd(10)} (${st.n}題): 盲猜Top-3=${pct(st.g3, st.n)} | 處理狀態投票=${pct(st.sv, st.n)}`);
}

// ========== 盲測 2：專項手機翻拍干擾測試（鎖定鑽石／祖母綠／合成／翡翠／紅藍寶新樣本共 24 題） ==========
function findThumbPath(item) {
  if (item.sourceLab === "Lotus Hyperion") {
    const p = path.join(LOTUS_THUMBS, `${item.id}.jpg`);
    return fs.existsSync(p) ? p : null;
  }
  for (const ext of ["jpg", "png", "webp"]) {
    const p = path.join(MULTI_THUMBS, `${item.id}.${ext}`);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

const stressCandidates = [];
const pickFrom = (pred, count) => {
  const found = [];
  for (let i = 0; i < N; i++) {
    if (pred(catalog[i]) && findThumbPath(catalog[i])) found.push(i);
  }
  const step = Math.max(1, Math.floor(found.length / Math.max(1, count)));
  for (let k = 0; k < count && k * step < found.length; k++) {
    const idx = found[k * step];
    if (!stressCandidates.includes(idx)) stressCandidates.push(idx);
  }
};

pickFrom((x) => x.gemCategory === "diamond" && x.sourceLab !== "Lotus Hyperion", 6);
pickFrom((x) => x.gemCategory === "emerald" && x.sourceLab !== "Lotus Hyperion", 6);
pickFrom((x) => x.statusTag === "synthetic" && x.sourceLab !== "Lotus Hyperion", 4);
pickFrom((x) => x.gemCategory === "jadeite", 4);
pickFrom((x) => (x.gemCategory === "ruby" || x.gemCategory === "sapphire") && x.sourceLab !== "Lotus Hyperion", 4);

console.log(`\n========== 盲測 2：專項手機翻拍干擾盲測（${stressCandidates.length} 題：裁切76% + 旋轉90° + 亮度偏移） ==========`);
env.allowLocalModels = false;
const extractor = await pipeline("image-feature-extraction", "Xenova/dinov2-small", { dtype: "q8" });

function rotate90RawImage(img) {
  const { width, height, channels, data } = img;
  const out = new Uint8ClampedArray(width * height * channels);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const nx = height - 1 - y;
      const ny = x;
      const srcOff = (y * width + x) * channels;
      const dstOff = (ny * height + nx) * channels;
      for (let c = 0; c < channels; c++) out[dstOff + c] = data[srcOff + c];
    }
  }
  return new RawImage(out, height, width, channels);
}

function cropCenterAndShift(img, ratio = 0.76, brightDelta = 12) {
  const { width, height, channels, data } = img;
  const cw = Math.max(32, Math.floor(width * ratio));
  const ch = Math.max(32, Math.floor(height * ratio));
  const x0 = Math.floor((width - cw) / 2);
  const y0 = Math.floor((height - ch) / 2);
  const out = new Uint8ClampedArray(cw * ch * channels);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const srcOff = ((y + y0) * width + (x + x0)) * channels;
      const dstOff = (y * cw + x) * channels;
      for (let c = 0; c < channels; c++) {
        out[dstOff + c] = Math.max(0, Math.min(255, data[srcOff + c] + brightDelta));
      }
    }
  }
  return new RawImage(out, cw, ch, channels);
}

function extractVec(out) {
  const data = out.data;
  const nTokens = out.dims[1];
  const cls = new Float32Array(DIM);
  let nc = 0;
  for (let d = 0; d < DIM; d++) { cls[d] = data[d]; nc += cls[d] * cls[d]; }
  nc = Math.sqrt(nc) || 1;
  for (let d = 0; d < DIM; d++) cls[d] /= nc;

  const patch = new Float32Array(DIM);
  const cnt = Math.max(1, nTokens - 1);
  for (let t = 1; t < nTokens; t++) {
    const off = t * DIM;
    for (let d = 0; d < DIM; d++) patch[d] += data[off + d];
  }
  let np = 0;
  for (let d = 0; d < DIM; d++) { patch[d] /= cnt; np += patch[d] * patch[d]; }
  np = Math.sqrt(np) || 1;
  for (let d = 0; d < DIM; d++) patch[d] /= np;

  const v = new Float32Array(DIM);
  let nv = 0;
  for (let d = 0; d < DIM; d++) {
    v[d] = cls[d] * meta.wCls + patch[d] * meta.wPatch;
    nv += v[d] * v[d];
  }
  nv = Math.sqrt(nv) || 1;
  for (let d = 0; d < DIM; d++) v[d] /= nv;
  return v;
}

let selfTop1 = 0;
let crossStatusTop3 = 0;
for (let idxPos = 0; idxPos < stressCandidates.length; idxPos++) {
  const qi = stressCandidates[idxPos];
  const item = catalog[qi];
  const fp = findThumbPath(item);
  const origImg = await RawImage.read(fp);
  // 模擬手機翻拍干擾：裁切 76% + 亮度偏移 + 旋轉 90°
  const perturbed = rotate90RawImage(cropCenterAndShift(origImg, 0.76, idxPos % 2 === 0 ? 14 : -14));

  // 4 角度抗旋轉（與瀏覽器端完全相同邏輯！）
  const r0 = perturbed;
  const r90 = rotate90RawImage(r0);
  const r180 = rotate90RawImage(r90);
  const r270 = rotate90RawImage(r180);
  const qVecs = [];
  for (const rImg of [r0, r90, r180, r270]) {
    qVecs.push(extractVec(await extractor(rImg)));
  }

  // 全庫 Max-Sim 檢索
  const scores = [];
  for (let j = 0; j < N; j++) {
    const off = j * DIM;
    let maxDot = -1;
    for (const qv of qVecs) {
      let dot = 0;
      for (let d = 0; d < DIM; d++) dot += qv[d] * mat[off + d];
      if (dot > maxDot) maxDot = dot;
    }
    scores.push({ idx: j, sim: maxDot });
  }
  scores.sort((a, b) => b.sim - a.sim);
  const hitSelf = scores[0].idx === qi;
  if (hitSelf) selfTop1++;

  const scopedNoSelf = scores.filter((s) => s.idx !== qi && catalog[s.idx].gemCategory === item.gemCategory).slice(0, 3);
  const hitCross = scopedNoSelf.some((s) => coarseStatus(catalog[s.idx].statusTag) === coarseStatus(item.statusTag));
  if (hitCross) crossStatusTop3++;

  console.log(
    `  [${idxPos + 1}/${stressCandidates.length}] ${item.id} (${item.sourceLab}|${item.gemZh}|${item.statusZh}) -> ` +
      `找回原石:${hitSelf ? "✓TOP-1" : "✗(" + catalog[scores[0].idx].id + ")"} (${(scores[0].sim * 100).toFixed(1)}%) | 排己同狀態Top-3:${hitCross ? "✓" : "✗"}`
  );
}

console.log(
  `\n>>> 專項干擾盲測結論：找回原石 Top-1 = ${selfTop1}/${stressCandidates.length} (${pct(selfTop1, stressCandidates.length)}) | 排己跨石同狀態 Top-3 = ${crossStatusTop3}/${stressCandidates.length} (${pct(crossStatusTop3, stressCandidates.length)})`
);

// ========== 盲測 3：四大實驗室原圖瀏覽器 Referer 可讀性抽測 ==========
console.log(`\n========== 盲測 3：四大實驗室原圖 Referer 載入驗證 ==========`);
for (const lab of Object.keys(meta.labCounts || {})) {
  const sample = catalog.find((c) => c.sourceLab === lab);
  if (!sample) continue;
  try {
    const r = await fetch(sample.thumbUrl, {
      headers: { "User-Agent": "Mozilla/5.0", Referer: "http://127.0.0.1:3010/" },
    });
    console.log(`  ${lab.padEnd(16)} | ${sample.id} | HTTP ${r.status} | ${r.headers.get("content-type")} | ${r.headers.get("content-length") || "?"} bytes`);
  } catch (e) {
    console.log(`  ${lab.padEnd(16)} | ERR: ${e.message}`);
  }
}
