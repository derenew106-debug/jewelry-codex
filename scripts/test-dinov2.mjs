import { pipeline, env } from "@huggingface/transformers";

env.allowLocalModels = false;
// 若無 onnxruntime-node 原生二進位，自動切 wasm
console.log("Loading Xenova/dinov2-small (q8)...");
const t0 = Date.now();
const extractor = await pipeline("image-feature-extraction", "Xenova/dinov2-small", {
  dtype: "q8",
});
console.log("Model loaded in", Date.now() - t0, "ms");

const t1 = Date.now();
const out = await extractor("https://www.lotusgemology.com/media/lotus/lgi/thumb/LGI-001891.jpg");
console.log("Extracted dims:", out.dims, "len:", out.data.length, "in", Date.now() - t1, "ms");
console.log("First 6 values:", Array.from(out.data.slice(0, 6)).map((v) => Number(v.toFixed(4))));
