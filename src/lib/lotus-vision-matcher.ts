import { INSTRUMENT_EVIDENCE_ITEMS } from "@/lib/inclusion-analyzer";
import {
  prepareAutoCalibratedViews,
  type ImageExposureReport,
  type PixelBuffer,
} from "@/lib/microscope-image-prep";
import { withBasePath } from "@/lib/asset-path";
import type { GemCategoryId } from "@/types/codex";

export interface LotusSampleItem {
  id: string;
  sourceLab?: "Lotus Hyperion" | "AIGS" | "SSEF" | "GGTL" | "AGL" | "Gem-A" | "GIA G&G";
  pageUrl: string;
  thumbUrl: string;
  fullUrl: string;
  gemCategory: GemCategoryId;
  gemRaw: string;
  gemZh: string;
  origin: string;
  originZh: string;
  enhancement: string;
  statusTag:
    | "natural_unheated"
    | "heated"
    | "heated_flux"
    | "diffused"
    | "oil_resin"
    | "lead_glass"
    | "dyed_coated"
    | "irradiated"
    | "synthetic"
    | "unspecified";
  statusZh: string;
  lighting: string;
  fov: string;
  photographer: string;
  description: string;
  reference: string;
}

export interface LotusIndexMeta {
  version?: number;
  model: string;
  dtype: string;
  numRegisters?: number;
  count: number;
  dim: number;
  wCls: number;
  wPatch: number;
  concat: boolean;
  centered?: boolean;
  meanVec?: number[];
  cslsLambda?: number;
  cslsFile?: string;
  quantScale: number;
  source: string;
  labCounts?: Record<string, number>;
  categoryCounts?: Record<string, number>;
  builtAt: string;
}

export interface LotusVisualMatch {
  item: LotusSampleItem;
  /** 真實 DINOv2 4角度抗旋轉餘弦相似度（0~100%） */
  visualSimPct: number;
  /** 結合多張支撐與前段精密儀器證據之綜合排序分數（0~100） */
  finalScorePct: number;
  /** 匹配到的最佳旋轉角（0 / 90 / 180 / 270°） */
  bestRotationDeg: number;
  /** 係由使用者上傳的第幾張照片（1-based）命中最高相似度 */
  matchedPhotoIndex: number;
  /** 全部上傳照片中有幾張的 Top-12 共同命中同處理狀態或同一原石 */
  multiPhotoSupportCount: number;
  /** 與前段儀器證據之吻合項 */
  instrumentMatches: string[];
  /** 與前段儀器證據之衝突警訊 */
  instrumentConflicts: string[];
}

export interface PerPhotoBestSummary {
  photoIndex: number; // 1-based
  sampleId: string;
  sourceLab: string;
  gemZh: string;
  originZh: string;
  statusTag: LotusSampleItem["statusTag"];
  statusZh: string;
  visualSimPct: number;
  exposureReport: ImageExposureReport;
  correctedPreviewUrl: string;
}

export interface PrimaryVerdictBanner {
  riskLevel: "natural" | "warn" | "danger";
  statusTitle: string;
  gemTitle: string;
  originTitle: string;
  topWeightPct: number;
  headline: string;
  subHeadline: string;
  highRiskSpotAlert: string | null;
}

export interface LotusConsensusSummary {
  primaryVerdict: PrimaryVerdictBanner;
  perPhotoBest: PerPhotoBestSummary[];
  statusConsensus: Array<{ statusTag: string; statusZh: string; weightPct: number; count: number }>;
  originConsensus: Array<{ originZh: string; weightPct: number; count: number }>;
  gemConsensus: Array<{ gemZh: string; weightPct: number; count: number }>;
  overallAdvice: string;
  hasConflict: boolean;
  conflictWarnings: string[];
  poolSize: number;
  photoCount: number;
  elapsedMs: number;
}

export interface VisionProgress {
  stage: "loading_index" | "loading_model" | "extracting" | "matching" | "done";
  message: string;
  percent: number;
}

// 單例快取：索引與 DINOv2 模型只需載入一次
let cachedIndex: {
  meta: LotusIndexMeta;
  catalog: LotusSampleItem[];
  vectors: Float32Array;
  r10: Float32Array | null;
  meanVec: Float32Array | null;
} | null = null;
let indexPromise: Promise<{
  meta: LotusIndexMeta;
  catalog: LotusSampleItem[];
  vectors: Float32Array;
  r10: Float32Array | null;
  meanVec: Float32Array | null;
}> | null = null;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cachedExtractor: any = null;
let cachedModelId: string | null = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let extractorPromise: Promise<any> | null = null;

interface CachedPhotoEmbedding {
  vecs: Array<{ deg: number; weight: number; vec: Float32Array; viewName: string }>;
  exposureReport: ImageExposureReport;
  correctedPreviewUrl: string;
}

// 每張已上傳照片的多視角＋自動曝光包圍 DINOv2 向量快取（新增第 2、3 張時免重算舊圖！）
const photoEmbeddingCache = new Map<string, CachedPhotoEmbedding>();

function photoCacheKey(dataUrl: string, modelId: string): string {
  return `${modelId}:${dataUrl.length}:${dataUrl.slice(0, 48)}:${dataUrl.slice(-48)}`;
}

/** 載入六大權威實驗室真實顯微樣本目錄、量化 DINOv2 向量與 CSLS 樞紐抑制檔 */
export async function loadLotusIndex(): Promise<{
  meta: LotusIndexMeta;
  catalog: LotusSampleItem[];
  vectors: Float32Array;
  r10: Float32Array | null;
  meanVec: Float32Array | null;
}> {
  if (cachedIndex) return cachedIndex;
  if (indexPromise) return indexPromise;

  indexPromise = (async () => {
    const [metaRes, catRes, binRes] = await Promise.all([
      fetch(withBasePath("/data/lotus-index-meta.json")),
      fetch(withBasePath("/data/lotus-catalog.json")),
      fetch(withBasePath("/data/lotus-embeddings-i8.bin")),
    ]);
    if (!metaRes.ok || !catRes.ok || !binRes.ok) {
      throw new Error("無法載入六大權威實驗室深度視覺向量索引檔");
    }
    const meta = (await metaRes.json()) as LotusIndexMeta;
    const catalog = (await catRes.json()) as LotusSampleItem[];
    const i8 = new Int8Array(await binRes.arrayBuffer());
    const vectors = new Float32Array(i8.length);
    const s = meta.quantScale;
    for (let i = 0; i < i8.length; i++) {
      vectors[i] = i8[i] * s;
    }

    let r10: Float32Array | null = null;
    if (meta.cslsFile && meta.cslsLambda && meta.cslsLambda > 0) {
      try {
        const rRes = await fetch(withBasePath(meta.cslsFile));
        if (rRes.ok) {
          r10 = new Float32Array(await rRes.arrayBuffer());
        }
      } catch {
        r10 = null;
      }
    }

    const meanVec =
      meta.centered && Array.isArray(meta.meanVec) && meta.meanVec.length === meta.dim
        ? new Float32Array(meta.meanVec)
        : null;

    cachedIndex = { meta, catalog, vectors, r10, meanVec };
    return cachedIndex;
  })();

  return indexPromise;
}

/** 載入免 API Key 瀏覽器本機 Meta DINOv2-with-registers-small (q8 ONNX) 模型 */
async function getDINOv2Extractor(modelId: string, onProgress?: (p: VisionProgress) => void) {
  if (cachedExtractor && cachedModelId === modelId) return cachedExtractor;
  if (extractorPromise && cachedModelId === modelId) return extractorPromise;

  cachedModelId = modelId;
  extractorPromise = (async () => {
    onProgress?.({
      stage: "loading_model",
      message: "首次載入本機免 Key 升級視覺模型（DINOv2-with-Registers，約 23MB，完成後將永久快取）...",
      percent: 15,
    });

    const tf = await import("@huggingface/transformers");
    tf.env.allowLocalModels = false;
    tf.env.useBrowserCache = true;

    const extractor = await tf.pipeline("image-feature-extraction", modelId, {
      dtype: "q8",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      progress_callback: (ev: any) => {
        if (ev && typeof ev.progress === "number") {
          const pct = Math.min(60, Math.max(15, Math.round(15 + ev.progress * 0.44)));
          onProgress?.({
            stage: "loading_model",
            message: `下載並初始化 DINOv2-Registers 視覺神經網路中... ${Math.round(ev.progress)}%（免 API Key）`,
            percent: pct,
          });
        }
      },
    });
    cachedExtractor = extractor;
    return extractor;
  })();

  try {
    return await extractorPromise;
  } catch (err) {
    extractorPromise = null;
    cachedModelId = null;
    throw err;
  }
}

function imageElementToPixelBuffer(img: HTMLImageElement, maxSide = 336): PixelBuffer {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(32, Math.round(img.naturalWidth * scale));
  const h = Math.max(32, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  return { data: new Uint8ClampedArray(imgData.data), width: w, height: h };
}

function pixelBufferToDataUrl(buf: PixelBuffer): string {
  const canvas = document.createElement("canvas");
  canvas.width = buf.width;
  canvas.height = buf.height;
  const ctx = canvas.getContext("2d")!;
  const imgData = ctx.createImageData(buf.width, buf.height);
  imgData.data.set(buf.data);
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL("image/jpeg", 0.92);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function poolDINOv2Output(out: any, meta: LotusIndexMeta, meanVec: Float32Array | null): Float32Array {
  const DIM = meta.dim;
  const data = out.data as Float32Array;
  const nTokens = out.dims[1] as number;
  const numRegisters = meta.numRegisters ?? 0;
  const patchStart = 1 + numRegisters;

  const cls = new Float32Array(DIM);
  let nc = 0;
  for (let d = 0; d < DIM; d++) {
    cls[d] = data[d];
    nc += cls[d] * cls[d];
  }
  nc = Math.sqrt(nc) || 1;
  for (let d = 0; d < DIM; d++) cls[d] /= nc;

  const patch = new Float32Array(DIM);
  const cnt = Math.max(1, nTokens - patchStart);
  for (let t = patchStart; t < nTokens; t++) {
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

  const v = new Float32Array(DIM);
  let nv = 0;
  for (let d = 0; d < DIM; d++) {
    v[d] = cls[d] * meta.wCls + patch[d] * meta.wPatch;
    nv += v[d] * v[d];
  }
  nv = Math.sqrt(nv) || 1;
  for (let d = 0; d < DIM; d++) v[d] /= nv;

  // V2 冠軍：對稱全庫 Mean-Centering 去偏置再 L2 正規化，大幅拉開不同包裹體角度分離度！
  if (meanVec && meanVec.length === DIM) {
    let nc2 = 0;
    for (let d = 0; d < DIM; d++) {
      v[d] -= meanVec[d];
      nc2 += v[d] * v[d];
    }
    nc2 = Math.sqrt(nc2) || 1;
    for (let d = 0; d < DIM; d++) v[d] /= nc2;
  }
  return v;
}

/** 將去中心化或原生餘弦值校正為直覺 0~99.9% 相似度讀數 */
function toDisplaySimPct(rawDot: number, isCentered: boolean): number {
  if (!isCentered) {
    return Math.max(0, Math.min(99.9, Number((rawDot * 100).toFixed(1))));
  }
  // 去中心化餘弦：無關樣本 ~0.0，實務高度相像跨石 ~0.48~0.75，同石 ~0.82~0.98
  const scaled = ((rawDot + 0.12) / 1.12) * 100;
  return Math.max(0, Math.min(99.9, Number(scaled.toFixed(1))));
}

function isHighRiskStatus(tag: LotusSampleItem["statusTag"]): boolean {
  return (
    tag === "synthetic" ||
    tag === "lead_glass" ||
    tag === "diffused" ||
    tag === "dyed_coated"
  );
}

function isTreatedWarnStatus(tag: LotusSampleItem["statusTag"]): boolean {
  return (
    tag === "heated" ||
    tag === "heated_flux" ||
    tag === "oil_resin" ||
    tag === "irradiated"
  );
}

function evaluateInstrumentAlignment(
  item: LotusSampleItem,
  instrumentSignals: string[]
): { bonus: number; matches: string[]; conflicts: string[] } {
  if (instrumentSignals.length === 0) return { bonus: 0, matches: [], conflicts: [] };
  const sigMap = new Map(INSTRUMENT_EVIDENCE_ITEMS.map((s) => [s.id, s]));
  const matches: string[] = [];
  const conflicts: string[] = [];
  let bonus = 0;

  const isUnheated = item.statusTag === "natural_unheated";
  const isHeated = item.statusTag === "heated" || item.statusTag === "heated_flux";
  const isLeadGlass = item.statusTag === "lead_glass";
  const isDiffused = item.statusTag === "diffused";
  const isOilResin = item.statusTag === "oil_resin";
  const isSynthetic = item.statusTag === "synthetic";
  const originLower = item.origin.toLowerCase();

  for (const sid of instrumentSignals) {
    const meta = sigMap.get(sid);
    if (!meta) continue;
    const tag = `${meta.instrument}：${meta.label}`;

    if (sid === "ftir_cor_unheated") {
      if (isUnheated) {
        bonus += 6;
        matches.push(tag);
      } else if (isHeated || isDiffused || isLeadGlass || isSynthetic) {
        bonus -= 8;
        conflicts.push(`前段儀器支持無燒，但此圖為「${item.statusZh}」`);
      }
    }
    if (sid === "ftir_cor_3309" || sid === "ftir_cor_hpht" || sid === "glis_chalky") {
      if (isHeated || isDiffused) {
        bonus += 7;
        matches.push(tag);
      } else if (isUnheated) {
        bonus -= 7;
        conflicts.push(`前段儀器檢出加熱證據，但此圖為「無燒」`);
      }
    }
    if (sid === "ftir_leadglass" || sid === "edxrf_pb") {
      if (isLeadGlass) {
        bonus += 10;
        matches.push(tag);
      } else if (isUnheated) {
        bonus -= 8;
        conflicts.push(`前段檢出 Pb／鉛玻璃，但此圖為無處理`);
      }
    }
    if (
      sid === "edxrf_low_ga_syn" ||
      sid === "edxrf_syn_metal" ||
      sid === "ftir_em_hydro" ||
      sid === "ftir_dia_3123" ||
      sid === "glis_hpht_cross" ||
      sid === "glis_cvd_layer" ||
      sid === "raman_alx_corundum_fake"
    ) {
      if (isSynthetic) {
        bonus += 10;
        matches.push(tag);
      } else if (isUnheated) {
        bonus -= 9;
        conflicts.push(`前段儀器指向「合成／仿品」，與此天然圖衝突！`);
      }
    }
    if (sid === "ftir_em_natural_water") {
      if (isUnheated) {
        bonus += 6;
        matches.push(tag);
      } else if (isSynthetic) {
        bonus -= 8;
        conflicts.push(`前段見天然通道水，排除助熔劑合成`);
      }
    }
    if (
      sid === "ftir_em_cedar_oil" ||
      sid === "ftir_resin_oil" ||
      sid === "raman_resin_1608" ||
      sid === "glis_resin_glow"
    ) {
      if (isOilResin) {
        bonus += 8;
        matches.push(tag);
      } else if (isUnheated && item.gemCategory === "emerald") {
        bonus -= 5;
        conflicts.push(`前段測出油／樹脂充填，但此圖標示無充填`);
      }
    }
    if (sid === "edxrf_low_fe_high_v" || sid === "uvvis_ruby_low_fe" || sid === "uvvis_em_810_low") {
      if (
        originLower.includes("mogok") ||
        originLower.includes("myanmar") ||
        originLower.includes("kashmir") ||
        originLower.includes("sri lanka") ||
        originLower.includes("colombia")
      ) {
        bonus += 5;
        matches.push(tag);
      } else if (
        originLower.includes("mozambique") ||
        originLower.includes("thailand") ||
        originLower.includes("zambia")
      ) {
        bonus -= 4;
        conflicts.push(`前段呈低鐵變質型，與此高鐵產地 (${item.originZh}) 傾向不符`);
      }
    }
    if (sid === "edxrf_high_fe" || sid === "uvvis_ruby_high_fe" || sid === "uvvis_em_810_high") {
      if (
        originLower.includes("mozambique") ||
        originLower.includes("thailand") ||
        originLower.includes("zambia") ||
        originLower.includes("australia") ||
        originLower.includes("madagascar")
      ) {
        bonus += 5;
        matches.push(tag);
      }
    }
    if (sid === "raman_spinel_broad") {
      if (isHeated || isSynthetic) {
        bonus += 8;
        matches.push(tag);
      } else if (isUnheated) {
        bonus -= 8;
        conflicts.push(`前段尖晶拉曼 405 FWHM 展寬（有燒/合成），與此無燒圖衝突！`);
      }
    }
  }

  return { bonus, matches, conflicts };
}

/**
 * 支援「多張顯微照片聯合辨識」之免 API Key 本機 DINOv2-small 深度視覺比對引擎：
 * - 對每張照片各跑 4 角度抗旋轉（0°/90°/180°/270°），已算過的照片自動快取免重算。
 * - 整合全部照片各自的 Top-6 相似實拍樣本做多視角加權共識投票，顯著提升產地與處理判斷準確度！
 * - 內建「局部高危特徵保護機制」：若其中任一張拍到鉛玻璃／合成／擴散特徵，立即觸發紅旗警示不被其他照片稀釋！
 */
export async function runMultiPhotoLotusVisualSearch(params: {
  photoDataUrls: string[];
  gemCategory: GemCategoryId | "all";
  gemFreeText?: string;
  instrumentSignals: string[];
  onProgress?: (p: VisionProgress) => void;
}): Promise<{ matches: LotusVisualMatch[]; consensus: LotusConsensusSummary }> {
  const t0 = performance.now();
  const { photoDataUrls, gemCategory, gemFreeText = "", instrumentSignals, onProgress } = params;
  const photos = photoDataUrls.filter(Boolean).slice(0, 6);
  if (photos.length === 0) {
    throw new Error("未提供顯微照片");
  }

  onProgress?.({
    stage: "loading_index",
    message: "載入六大權威實驗室（Lotus / AIGS / SSEF / GGTL / AGL / Gem-A）真實顯微向量索引...",
    percent: 8,
  });
  const { meta, catalog, vectors, r10, meanVec } = await loadLotusIndex();

  const extractor = await getDINOv2Extractor(meta.model, onProgress);
  const allPhotoEmbedded: CachedPhotoEmbedding[] = [];

  for (let pIdx = 0; pIdx < photos.length; pIdx++) {
    const url = photos[pIdx];
    const key = photoCacheKey(url, meta.model);
    const hit = photoEmbeddingCache.get(key);
    if (hit) {
      allPhotoEmbedded.push(hit);
      continue;
    }

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`第 ${pIdx + 1} 張顯微照片解碼失敗`));
      el.src = url;
    });

    // V2 暗場護色混合包圍：自動偵測目鏡黑圈、過曝／過暗／霧白，產生多組護色校正視圖！
    const rawBuf = imageElementToPixelBuffer(img, 336);
    const { report, previewBuffer, views } = prepareAutoCalibratedViews(rawBuf);
    const correctedPreviewUrl = pixelBufferToDataUrl(previewBuffer);

    const viewVecs: Array<{ deg: number; weight: number; vec: Float32Array; viewName: string }> = [];
    for (let vi = 0; vi < views.length; vi++) {
      const vw = views[vi];
      const stepPct =
        62 + Math.round(((pIdx * views.length + vi + 1) / (photos.length * views.length)) * 30);
      onProgress?.({
        stage: "extracting",
        message: `DINOv2-Registers 分析第 ${pIdx + 1}/${photos.length} 張（${report.diagnosisZh} · 視圖 ${vi + 1}/${views.length}）...`,
        percent: Math.min(93, stepPct),
      });
      const vUrl = pixelBufferToDataUrl(vw.buffer);
      const out = await extractor(vUrl);
      viewVecs.push({
        deg: vw.deg,
        weight: vw.weight,
        vec: poolDINOv2Output(out, meta, meanVec),
        viewName: vw.name,
      });
    }

    const bundle: CachedPhotoEmbedding = {
      vecs: viewVecs,
      exposureReport: report,
      correctedPreviewUrl,
    };
    photoEmbeddingCache.set(key, bundle);
    if (photoEmbeddingCache.size > 24) {
      const oldest = photoEmbeddingCache.keys().next().value;
      if (oldest) photoEmbeddingCache.delete(oldest);
    }
    allPhotoEmbedded.push(bundle);
  }

  onProgress?.({
    stage: "matching",
    message: `正在以去中心化＋CSLS 樞紐抑制融合 ${photos.length} 張實拍 × ${catalog.length} 張六大實驗室原圖...`,
    percent: 95,
  });

  // 建立篩選索引池
  let candidateIndices: number[] = [];
  for (let j = 0; j < catalog.length; j++) {
    if (gemCategory === "all" || catalog[j].gemCategory === gemCategory) {
      candidateIndices.push(j);
    }
  }
  if (candidateIndices.length === 0) {
    candidateIndices = catalog.map((_, idx) => idx);
  }
  const poolSize = candidateIndices.length;
  const dim = meta.dim;
  const isCentered = Boolean(meanVec);
  const cslsLambda = r10 && meta.cslsLambda ? meta.cslsLambda : 0;
  const kw = gemFreeText.trim().toLowerCase();
  const kwTokens = kw ? kw.split(/[\s,、/]+/).filter((t) => t.length >= 1) : [];

  // 逐張計算每張照片對整個候選池的 CSLS 校正排序分數與原始去中心化餘弦，保留每張 Top-6 聯合投票！
  const perPhotoTopLists: Array<
    Array<{ idx: number; rankScore: number; rawDot: number; deg: number }>
  > = [];
  const perPhotoBest: PerPhotoBestSummary[] = [];

  const bestPerSample = new Map<
    number,
    { bestRank: number; bestDot: number; bestDeg: number; bestPhotoIdx: number; sumRank: number }
  >();

  for (let pIdx = 0; pIdx < allPhotoEmbedded.length; pIdx++) {
    const bundle = allPhotoEmbedded[pIdx];
    const viewVecs = bundle.vecs;
    const listForPhoto: Array<{ idx: number; rankScore: number; rawDot: number; deg: number }> = [];

    for (const j of candidateIndices) {
      const off = j * dim;
      const hubPenalty = cslsLambda > 0 && r10 ? cslsLambda * r10[j] : 0;
      let bestRank = -9;
      let bestDot = -9;
      let bestDeg = 0;

      for (const rv of viewVecs) {
        let dot = 0;
        const qv = rv.vec;
        for (let d = 0; d < dim; d++) dot += qv[d] * vectors[off + d];
        const rScore = (dot - hubPenalty) * rv.weight;
        if (rScore > bestRank) {
          bestRank = rScore;
          bestDot = dot;
          bestDeg = rv.deg;
        }
      }
      listForPhoto.push({ idx: j, rankScore: bestRank, rawDot: bestDot, deg: bestDeg });

      const prev = bestPerSample.get(j);
      if (!prev) {
        bestPerSample.set(j, {
          bestRank,
          bestDot,
          bestDeg,
          bestPhotoIdx: pIdx + 1,
          sumRank: bestRank,
        });
      } else {
        prev.sumRank += bestRank;
        if (bestRank > prev.bestRank) {
          prev.bestRank = bestRank;
          prev.bestDot = bestDot;
          prev.bestDeg = bestDeg;
          prev.bestPhotoIdx = pIdx + 1;
        }
      }
    }

    listForPhoto.sort((a, b) => b.rankScore - a.rankScore);
    perPhotoTopLists.push(listForPhoto.slice(0, 6));

    const best0 = listForPhoto[0];
    if (best0) {
      const it = catalog[best0.idx];
      perPhotoBest.push({
        photoIndex: pIdx + 1,
        sampleId: it.id,
        sourceLab: it.sourceLab || "Lotus Hyperion",
        gemZh: it.gemZh,
        originZh: it.originZh,
        statusTag: it.statusTag,
        statusZh: it.statusZh,
        visualSimPct: toDisplaySimPct(best0.rawDot, isCentered),
        exposureReport: bundle.exposureReport,
        correctedPreviewUrl: bundle.correctedPreviewUrl,
      });
    }
  }

  // 統計跨照片各處理狀態之支持度
  const statusSupportPhotoCount = new Map<string, number>();
  for (let pIdx = 0; pIdx < perPhotoTopLists.length; pIdx++) {
    const seenSt = new Set<string>();
    for (const hit of perPhotoTopLists[pIdx]) {
      seenSt.add(catalog[hit.idx].statusTag);
    }
    for (const st of seenSt) {
      statusSupportPhotoCount.set(st, (statusSupportPhotoCount.get(st) || 0) + 1);
    }
  }

  // 計算候選原石最終排行（CSLS 精準排序 ＋ 多張平均支撐 ＋ 前段儀器交叉驗證）
  const scored: Array<LotusVisualMatch & { _sortKey: number }> = [];
  for (const [j, agg] of bestPerSample.entries()) {
    const item = catalog[j];
    const visualSimPct = toDisplaySimPct(agg.bestDot, isCentered);
    const avgRank = agg.sumRank / photos.length;
    const blendedRank = photos.length > 1 ? agg.bestRank * 0.78 + avgRank * 0.22 : agg.bestRank;

    const align = evaluateInstrumentAlignment(item, instrumentSignals);

    let kwBonus = 0;
    if (kwTokens.length > 0) {
      const hay = `${item.gemZh} ${item.gemRaw} ${item.originZh} ${item.origin} ${item.statusZh} ${item.description}`.toLowerCase();
      for (const tk of kwTokens) {
        if (hay.includes(tk)) kwBonus += 2.5;
      }
    }

    const sortKey = blendedRank * 100 + align.bonus + kwBonus;
    const finalScorePct = Math.max(
      0,
      Math.min(99.9, Number((visualSimPct + align.bonus + kwBonus).toFixed(1)))
    );

    scored.push({
      item,
      visualSimPct,
      finalScorePct,
      bestRotationDeg: agg.bestDeg,
      matchedPhotoIndex: agg.bestPhotoIdx,
      multiPhotoSupportCount: statusSupportPhotoCount.get(item.statusTag) || 1,
      instrumentMatches: align.matches,
      instrumentConflicts: align.conflicts,
      _sortKey: sortKey,
    });
  }

  scored.sort((a, b) => b._sortKey - a._sortKey);
  const top8: LotusVisualMatch[] = scored.slice(0, 8).map((entry) => {
    const { _sortKey, ...rest } = entry;
    void _sortKey;
    return rest;
  });

  // === V2 盲測冠軍共識投票（指數溫標 Softmax 權重，並排除「處理未載明」干擾正式處理研判！） ===
  const stMap = new Map<string, { statusZh: string; weight: number; count: number }>();
  const origMap = new Map<string, { weight: number; count: number }>();
  const gemMap = new Map<string, { weight: number; count: number }>();
  let totalStatusW = 0;
  let totalGemW = 0;
  let totalOrigW = 0;

  // 檢查 Top-6 池內是否有具明確處理標註之樣本；若有，不讓 unspecified 稀釋無燒/有燒/合成共識！
  const hasExplicitStatusInPool = perPhotoTopLists.some((list) =>
    list.some((hit) => catalog[hit.idx].statusTag !== "unspecified")
  );

  for (const list of perPhotoTopLists) {
    for (let rank = 0; rank < list.length; rank++) {
      const hit = list[rank];
      const item = catalog[hit.idx];
      const align = evaluateInstrumentAlignment(item, instrumentSignals);
      const effRank = hit.rankScore + align.bonus / 120;
      const rankDecay = 1 / (1 + rank * 0.18);
      const w = Math.exp(Math.max(-1.5, effRank) * 7.5) * rankDecay;
      totalGemW += w;

      if (!hasExplicitStatusInPool || item.statusTag !== "unspecified") {
        totalStatusW += w;
        const stPrev = stMap.get(item.statusTag) || { statusZh: item.statusZh, weight: 0, count: 0 };
        stPrev.weight += w;
        stPrev.count += 1;
        stMap.set(item.statusTag, stPrev);
      }

      const gPrev = gemMap.get(item.gemZh) || { weight: 0, count: 0 };
      gPrev.weight += w;
      gPrev.count += 1;
      gemMap.set(item.gemZh, gPrev);

      if (item.originZh !== "產地未定／通用") {
        totalOrigW += w;
        const oPrev = origMap.get(item.originZh) || { weight: 0, count: 0 };
        oPrev.weight += w;
        oPrev.count += 1;
        origMap.set(item.originZh, oPrev);
      }
    }
  }

  const statusConsensus = [...stMap.entries()]
    .map(([statusTag, v]) => ({
      statusTag,
      statusZh: v.statusZh,
      weightPct: Math.round((v.weight / Math.max(1e-6, totalStatusW)) * 100),
      count: v.count,
    }))
    .sort((a, b) => b.weightPct - a.weightPct);

  const originConsensus = [...origMap.entries()]
    .map(([originZh, v]) => ({
      originZh,
      weightPct: Math.round((v.weight / Math.max(1e-6, totalOrigW)) * 100),
      count: v.count,
    }))
    .sort((a, b) => b.weightPct - a.weightPct)
    .slice(0, 4);

  const gemConsensus = [...gemMap.entries()]
    .map(([gemZh, v]) => ({
      gemZh,
      weightPct: Math.round((v.weight / Math.max(1e-6, totalGemW)) * 100),
      count: v.count,
    }))
    .sort((a, b) => b.weightPct - a.weightPct)
    .slice(0, 3);

  // 局部高危特徵保護：若任一張照片高度相像合成／鉛玻璃／擴散／染色，立刻獨立拉出警示！
  let highRiskSpotAlert: string | null = null;
  for (const pb of perPhotoBest) {
    if (isHighRiskStatus(pb.statusTag) && pb.visualSimPct >= 58) {
      highRiskSpotAlert = `⚠️ 第 #${pb.photoIndex} 張照片高度相像「${pb.statusZh}」（${pb.sourceLab} ${pb.sampleId}，實圖相似度 ${pb.visualSimPct}%），即使其他照片看似乾淨，仍務必以儀器逐項複檢該區域！`;
      break;
    }
  }

  // 偵測視覺與前段儀器衝突
  const conflictWarnings: string[] = [];
  for (const m of top8.slice(0, 3)) {
    for (const c of m.instrumentConflicts) {
      const msg = `${m.item.id}（照片 #${m.matchedPhotoIndex} 實圖 ${m.visualSimPct}%）：${c}`;
      if (!conflictWarnings.includes(msg)) conflictWarnings.push(msg);
    }
  }
  if (
    gemCategory === "diamond" &&
    instrumentSignals.includes("ftir_dia_iia") &&
    !instrumentSignals.includes("glis_natural_ok")
  ) {
    conflictWarnings.push("鑽石防漏鐵律：前段 FTIR 呈 Type IIa，未通過 GLIS 與 532/785nm PL 前嚴禁放行！");
  }

  // 組建頂部最顯眼研判主看板（Primary Verdict Banner）
  const topSt = statusConsensus[0];
  const topGem = gemConsensus[0];
  const topOrig = originConsensus[0];
  const topStatusTag = (topSt?.statusTag || top8[0]?.item.statusTag || "unspecified") as LotusSampleItem["statusTag"];

  const riskLevel: "natural" | "warn" | "danger" =
    isHighRiskStatus(topStatusTag) || Boolean(highRiskSpotAlert) || conflictWarnings.length > 0
      ? "danger"
      : isTreatedWarnStatus(topStatusTag)
      ? "warn"
      : "natural";

  const statusTitle = topSt?.statusZh || top8[0]?.item.statusZh || "待確認";
  const gemTitle = topGem?.gemZh || top8[0]?.item.gemZh || "寶石";
  const originTitle = topOrig ? `${topOrig.originZh} (${topOrig.weightPct}%)` : "產地未定（請佐以 EDXRF／拉曼）";

  const headline =
    riskLevel === "danger"
      ? `高危警示：疑似「${statusTitle}」— ${gemTitle}`
      : riskLevel === "warn"
      ? `疑似處理：「${statusTitle}」— ${gemTitle}`
      : `傾向「${statusTitle}」— ${gemTitle}`;

  const subHeadline =
    `已聯合比對 ${photos.length} 張顯微照 × ${poolSize} 張六大實驗室原圖` +
    (instrumentSignals.length > 0 ? ` ＋ ${instrumentSignals.length} 項前段儀器證據` : "") +
    ` ｜ 產地參考：${originTitle}`;

  const overallAdvice = `${headline}（${subHeadline}）。最像單顆為 ${top8[0]?.item.id}（實圖相似度 ${top8[0]?.visualSimPct.toFixed(1)}%）。`;

  onProgress?.({
    stage: "done",
    message: `已完成 ${photos.length} 張自動曝光校正與多視角聯合比對`,
    percent: 100,
  });

  return {
    matches: top8,
    consensus: {
      primaryVerdict: {
        riskLevel,
        statusTitle,
        gemTitle,
        originTitle,
        topWeightPct: topSt?.weightPct || 0,
        headline,
        subHeadline,
        highRiskSpotAlert,
      },
      perPhotoBest,
      statusConsensus,
      originConsensus,
      gemConsensus,
      overallAdvice,
      hasConflict: conflictWarnings.length > 0,
      conflictWarnings,
      poolSize,
      photoCount: photos.length,
      elapsedMs: Math.round(performance.now() - t0),
    },
  };
}
