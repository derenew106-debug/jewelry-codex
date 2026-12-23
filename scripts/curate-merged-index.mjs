/**
 * 精修與去雜訊：剔除 SSEF / Gem-A 少數非顯微外拍圖（整顆珠寶／實驗室機台／礦區風景），
 * 校正裂隙油螢光、鑽石玻璃充填閃光效應與石英岩染色仿翡翠標籤，並重新量化匯出至 public/data/。
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(
  "c:/Users/user/Desktop/大千AI百寶袋/鑑定 收購品處理系統.手錶價格追蹤 採購外出系統/珠寶鑑定法典"
);
const MERGED = path.join(ROOT, "scripts/merged-cache");
const PUB = path.join(ROOT, "public/data");

const DROP_IDS = new Set([
  "SSEF-JAD-0002",
  "SSEF-JAD-0004",
  "SSEF-DIA-0004",
  "SSEF-DIA-0005",
  "SSEF-DIA-0006",
  "SSEF-DIA-0010",
  "GEMA-DIA-0001",
  "GEMA-DIA-0002",
  "GEMA-EME-0005",
  "GEMA-EME-0006",
  "GEMA-EME-0007",
  "GEMA-EME-0008",
]);

const cat = JSON.parse(fs.readFileSync(path.join(MERGED, "merged_catalog.json"), "utf8"));
const clsBuf = fs.readFileSync(path.join(MERGED, "merged_cls_f32.bin"));
const patchBuf = fs.readFileSync(path.join(MERGED, "merged_patch_f32.bin"));
const clsF32 = new Float32Array(clsBuf.buffer, clsBuf.byteOffset, clsBuf.byteLength / 4);
const patchF32 = new Float32Array(patchBuf.buffer, patchBuf.byteOffset, patchBuf.byteLength / 4);
const DIM = 384;

const keptCat = [];
const keepIndices = [];
for (let i = 0; i < cat.length; i++) {
  const it = { ...cat[i] };
  if (DROP_IDS.has(it.id)) continue;
  it.description = (it.description || "").replace(/&#039;/g, "'");
  it.reference = (it.reference || "").replace(/&#039;/g, "'");
  if (it.id === "SSEF-EME-0004") {
    it.statusTag = "oil_resin";
    it.statusZh = "裂隙注油／注膠充填";
    it.enhancement = "Fissure-Filled (Oil Fluorescence)";
  }
  if (it.id === "SSEF-DIA-0002") {
    it.statusTag = "lead_glass";
    it.statusZh = "玻璃裂隙充填（閃光效應）";
    it.enhancement = "Glass Fracture-Filled (Flash Effect)";
  }
  if (it.id === "AIGS-JAD-0001") {
    it.gemZh = "翡翠仿品（染色石英岩）";
    it.statusTag = "dyed_coated";
    it.statusZh = "染色仿品（石英岩冒充翡翠）";
  }
  keptCat.push(it);
  keepIndices.push(i);
}

const N = keptCat.length;
const W_CLS = 0.35;
const W_PATCH = 0.65;
const combined = new Float32Array(N * DIM);
let maxAbs = 0;

for (let k = 0; k < N; k++) {
  const srcOff = keepIndices[k] * DIM;
  const dstOff = k * DIM;
  let norm = 0;
  for (let d = 0; d < DIM; d++) {
    const v = clsF32[srcOff + d] * W_CLS + patchF32[srcOff + d] * W_PATCH;
    combined[dstOff + d] = v;
    norm += v * v;
  }
  norm = Math.sqrt(norm) || 1;
  for (let d = 0; d < DIM; d++) {
    const val = combined[dstOff + d] / norm;
    combined[dstOff + d] = val;
    if (Math.abs(val) > maxAbs) maxAbs = Math.abs(val);
  }
}

const quantScale = maxAbs / 127;
const quantI8 = new Int8Array(N * DIM);
for (let i = 0; i < combined.length; i++) {
  quantI8[i] = Math.max(-127, Math.min(127, Math.round(combined[i] / quantScale)));
}

const labCounts = {};
const categoryCounts = {};
for (const it of keptCat) {
  labCounts[it.sourceLab] = (labCounts[it.sourceLab] || 0) + 1;
  categoryCounts[it.gemCategory] = (categoryCounts[it.gemCategory] || 0) + 1;
}

const meta = {
  model: "Xenova/dinov2-small",
  dtype: "q8",
  count: N,
  dim: DIM,
  wCls: W_CLS,
  wPatch: W_PATCH,
  concat: false,
  quantScale,
  source: "Lotus Hyperion + AIGS + SSEF + Gem-A",
  labCounts,
  categoryCounts,
  builtAt: new Date().toISOString(),
};

fs.writeFileSync(path.join(PUB, "lotus-embeddings-i8.bin"), Buffer.from(quantI8.buffer));
fs.writeFileSync(path.join(PUB, "lotus-catalog.json"), JSON.stringify(keptCat), "utf8");
fs.writeFileSync(path.join(PUB, "lotus-index-meta.json"), JSON.stringify(meta, null, 2), "utf8");

console.log("CURATED INDEX WRITTEN! Total:", N, "Dropped:", DROP_IDS.size);
console.log("By Lab:", labCounts);
console.log("By Gem:", categoryCounts);
console.log("Size KB:", (quantI8.byteLength / 1024).toFixed(1));
