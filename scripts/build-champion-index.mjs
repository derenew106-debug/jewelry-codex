/**
 * 冠軍視覺檢索引擎全庫建置腳本（2,466 張六大權威實驗室真實顯微實拍原圖）
 *
 * 基於 480 題跨六大實驗室分層盲測冠軍配置：
 * - 模型：onnx-community/dinov2-with-registers-small (q8, 23.3 MB, 4 register tokens, 384D)
 * - 池化：0.35 CLS + 0.65 MeanPatch（嚴格跳過 4 個 register tokens，patchStart = 5）
 * - 空間去偏置：全庫 Mean-Centering（輸出 384 維 meanVec 供瀏覽器即時對稱去中心化）
 * - 樞紐抑制：CSLS Hubness Suppression（預算每張原圖之 Top-10 鄰域均值 r10，輸出至 public/data/lotus-csls-r10.bin）
 * - 量化壓縮：int8 量化向量（public/data/lotus-embeddings-i8.bin，僅 ~925 KB）
 *
 * 涵蓋六大認證鑑定機構：
 *   Lotus Hyperion (1,863) + AIGS (480) + SSEF (55) + GGTL (50) + AGL (16) + Gem-A (5)
 */
import fs from "node:fs";
import path from "node:path";
import { pipeline, env } from "@huggingface/transformers";

const ROOT = path.resolve(
  "c:/Users/user/Desktop/大千AI百寶袋/鑑定 收購品處理系統.手錶價格追蹤 採購外出系統/珠寶鑑定法典"
);
const MASTER_PATH = path.join(ROOT, "scripts/master-catalog.json");
const CHAMPION_CACHE = path.join(ROOT, "scripts/champion-cache");
const PUBLIC_DATA = path.join(ROOT, "public/data");

fs.mkdirSync(CHAMPION_CACHE, { recursive: true });
fs.mkdirSync(PUBLIC_DATA, { recursive: true });

const MODEL_ID = "onnx-community/dinov2-with-registers-small";
const NUM_REGISTERS = 4;
const W_CLS = 0.35;
const W_PATCH = 0.65;
const CSLS_LAMBDA = 0.35;

function l2Normalize(vec) {
  let n = 0;
  for (let i = 0; i < vec.length; i++) n += vec[i] * vec[i];
  n = Math.sqrt(n) || 1;
  const out = new Float32Array(vec.length);
  for (let i = 0; i < vec.length; i++) out[i] = vec[i] / n;
  return out;
}

async function main() {
  const master = JSON.parse(fs.readFileSync(MASTER_PATH, "utf8"));
  console.log(`Loaded master catalog: ${master.length} verified photomicrographs.`);

  env.allowLocalModels = false;
  console.log(`Loading champion backbone: ${MODEL_ID} (q8)...`);
  const extractor = await pipeline("image-feature-extraction", MODEL_ID, { dtype: "q8" });

  const DIM = 384;
  const rawCombined = new Float32Array(master.length * DIM);
  const keptCatalog = [];
  const t0 = Date.now();

  for (let i = 0; i < master.length; i++) {
    const item = master[i];
    try {
      const out = await extractor(item.localPath);
      const data = out.data;
      const nTokens = out.dims[1];
      const patchStart = 1 + NUM_REGISTERS; // token 0 = CLS, tokens 1..4 = registers, tokens 5..end = patches
      const patchCount = Math.max(1, nTokens - patchStart);

      const clsRaw = new Float32Array(DIM);
      for (let d = 0; d < DIM; d++) clsRaw[d] = data[d];
      const clsNorm = l2Normalize(clsRaw);

      const patchRaw = new Float32Array(DIM);
      for (let t = patchStart; t < nTokens; t++) {
        const off = t * DIM;
        for (let d = 0; d < DIM; d++) patchRaw[d] += data[off + d];
      }
      for (let d = 0; d < DIM; d++) patchRaw[d] /= patchCount;
      const patchNorm = l2Normalize(patchRaw);

      const comb = new Float32Array(DIM);
      for (let d = 0; d < DIM; d++) comb[d] = clsNorm[d] * W_CLS + patchNorm[d] * W_PATCH;
      const combNorm = l2Normalize(comb);

      const idxOut = keptCatalog.length;
      rawCombined.set(combNorm, idxOut * DIM);

      const clean = { ...item };
      delete clean.localPath;
      keptCatalog.push(clean);
    } catch (e) {
      console.warn(`  Skipped unreadable ${item.id}: ${e.message}`);
    }

    if ((i + 1) % 200 === 0 || i + 1 === master.length) {
      const sec = (Date.now() - t0) / 1000;
      const rate = (i + 1) / sec;
      const eta = Math.round((master.length - (i + 1)) / Math.max(0.1, rate));
      console.log(`[Champion Embed] ${i + 1}/${master.length} (${((i + 1) / master.length * 100).toFixed(1)}%) | ${rate.toFixed(1)} img/s | ETA ${eta}s`);
    }
  }

  const N = keptCatalog.length;
  console.log(`\nComputing Mean-Centering vector across ${N} samples...`);
  const meanVec = new Float32Array(DIM);
  for (let i = 0; i < N; i++) {
    const off = i * DIM;
    for (let d = 0; d < DIM; d++) meanVec[d] += rawCombined[off + d];
  }
  for (let d = 0; d < DIM; d++) meanVec[d] /= N;

  const centeredMat = new Float32Array(N * DIM);
  let maxAbs = 0;
  for (let i = 0; i < N; i++) {
    const off = i * DIM;
    let norm = 0;
    for (let d = 0; d < DIM; d++) {
      const v = rawCombined[off + d] - meanVec[d];
      centeredMat[off + d] = v;
      norm += v * v;
    }
    norm = Math.sqrt(norm) || 1;
    for (let d = 0; d < DIM; d++) {
      const val = centeredMat[off + d] / norm;
      centeredMat[off + d] = val;
      if (Math.abs(val) > maxAbs) maxAbs = Math.abs(val);
    }
  }

  console.log(`Computing CSLS Top-10 hubness neighborhood scores (r10) for ${N} samples...`);
  const r10 = new Float32Array(N);
  const top10Buf = new Float32Array(10);
  for (let i = 0; i < N; i++) {
    const offI = i * DIM;
    top10Buf.fill(-2);
    for (let j = 0; j < N; j++) {
      if (i === j) continue;
      const offJ = j * DIM;
      let dot = 0;
      for (let d = 0; d < DIM; d++) dot += centeredMat[offI + d] * centeredMat[offJ + d];
      if (dot > top10Buf[9]) {
        let pos = 9;
        while (pos > 0 && dot > top10Buf[pos - 1]) {
          top10Buf[pos] = top10Buf[pos - 1];
          pos--;
        }
        top10Buf[pos] = dot;
      }
    }
    let sum = 0;
    for (let k = 0; k < 10; k++) sum += top10Buf[k];
    r10[i] = sum / 10;
  }

  // int8 量化寫出
  const quantScale = maxAbs / 127;
  const quantI8 = new Int8Array(N * DIM);
  for (let i = 0; i < centeredMat.length; i++) {
    quantI8[i] = Math.max(-127, Math.min(127, Math.round(centeredMat[i] / quantScale)));
  }

  const labCounts = {};
  const categoryCounts = {};
  for (const it of keptCatalog) {
    labCounts[it.sourceLab] = (labCounts[it.sourceLab] || 0) + 1;
    categoryCounts[it.gemCategory] = (categoryCounts[it.gemCategory] || 0) + 1;
  }

  const meta = {
    version: 2,
    model: MODEL_ID,
    dtype: "q8",
    numRegisters: NUM_REGISTERS,
    count: N,
    dim: DIM,
    wCls: W_CLS,
    wPatch: W_PATCH,
    concat: false,
    centered: true,
    meanVec: Array.from(meanVec).map((x) => Number(x.toFixed(6))),
    cslsLambda: CSLS_LAMBDA,
    cslsFile: "/data/lotus-csls-r10.bin",
    quantScale,
    source: "Lotus Hyperion + AIGS + SSEF + GGTL + AGL + Gem-A",
    labCounts,
    categoryCounts,
    builtAt: new Date().toISOString(),
  };

  fs.writeFileSync(path.join(CHAMPION_CACHE, "champion_centered_f32.bin"), Buffer.from(centeredMat.buffer));
  fs.writeFileSync(path.join(PUBLIC_DATA, "lotus-embeddings-i8.bin"), Buffer.from(quantI8.buffer));
  fs.writeFileSync(path.join(PUBLIC_DATA, "lotus-csls-r10.bin"), Buffer.from(r10.buffer));
  fs.writeFileSync(path.join(PUBLIC_DATA, "lotus-catalog.json"), JSON.stringify(keptCatalog), "utf8");
  fs.writeFileSync(path.join(PUBLIC_DATA, "lotus-index-meta.json"), JSON.stringify(meta, null, 2), "utf8");

  console.log(`\n=== CHAMPION V2 INDEX BUILT SUCCESSFULLY ===`);
  console.log(`Total: ${N} | Embeddings: ${(quantI8.byteLength / 1024).toFixed(1)} KB | CSLS r10: ${(r10.byteLength / 1024).toFixed(1)} KB`);
  console.log(`By Lab:`, labCounts);
  console.log(`By Gem:`, categoryCounts);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
