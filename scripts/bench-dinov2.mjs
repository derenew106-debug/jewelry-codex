import { pipeline, env } from "@huggingface/transformers";

// 1. 測試跨站 Referer 載入 Lotus 縮圖是否放行
const imgRes = await fetch("https://www.lotusgemology.com/media/lotus/lgi/thumb/LGI-001891.jpg", {
  headers: { Referer: "http://127.0.0.1:3010/", "User-Agent": "Mozilla/5.0" },
});
console.log("Thumb with Referer status:", imgRes.status, "type:", imgRes.headers.get("content-type"), "bytes:", (await imgRes.arrayBuffer()).byteLength);

// 2. 測 10 張 DINOv2-small 穩定速度
env.allowLocalModels = false;
const extractor = await pipeline("image-feature-extraction", "Xenova/dinov2-small", { dtype: "q8" });
const ids = ["LGI-000001", "LGI-000002", "LGI-000003", "LGI-000004", "LGI-000005", "LGI-000006", "LGI-000007", "LGI-000008", "LGI-000009", "LGI-000010"];
const t0 = Date.now();
for (const id of ids) {
  await extractor(`https://www.lotusgemology.com/media/lotus/lgi/thumb/${id}.jpg`);
}
const dt = Date.now() - t0;
console.log(`10 images took ${dt} ms (avg ${Math.round(dt / 10)} ms/img)`);
