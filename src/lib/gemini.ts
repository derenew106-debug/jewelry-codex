import { GoogleGenAI } from "@google/genai";
import { ALL_FTIR_SPECTRA } from "@/data/ftir-all";

export type AnalysisMode =
  | "ftir_transmission"
  | "ftir_reflection"
  | "raman_532"
  | "raman_785"
  | "uv_vis_nir"
  | "edxrf"
  | "glis"
  | "inclusion";

export interface AiAnalysisResult {
  summary: string;
  detectedFeatures: string[];
  candidateGems: Array<{
    gem: string;
    natureAndTreatment: string;
    confidence: "高" | "中" | "低（需補測）";
    reasoning: string;
    matchedFtirCodes?: string[];
  }>;
  originAssessment: string;
  mandatoryNextChecks: string[];
  authorityReferences: string[];
  cautionNote: string;
}

const MODE_LABELS: Record<AnalysisMode, string> = {
  ftir_transmission: "FTIR 紅外光譜（穿透模式，6000–1000 cm⁻¹）",
  ftir_reflection: "FTIR 紅外光譜（鏡面反射 / DRIFTS 模式）",
  raman_532: "532nm 綠光拉曼 / PL 光致發光光譜",
  raman_785: "785nm 紅光拉曼光譜",
  uv_vis_nir: "UV-Vis-NIR 紫外-可見-近紅外吸收／反射光譜",
  edxrf: "EDXRF 能量色散 X 射線螢光元素成分分析報表",
  glis: "GLIS 超短波紫外螢光／磷光成像照片",
  inclusion: "彩色寶石／鑽石顯微包裹體照片（天然性／處理／產地分析）",
};

/**
 * 嚴格權威約束 Gemini 多模態視覺判讀引擎
 * 所有推論強制與 GIA / SSEF / Lotus / Gübelin / AGL / AIGS / Hainschwang / RRUFF 法典規則對照，
 * 並強制輸出「防漏必查項目」，杜絕漏檢 HPHT / 低溫燒 / 注膠 / 合成！
 */
export async function analyzeGemImageWithGemini(params: {
  apiKey: string;
  model: string;
  mode: AnalysisMode;
  imageBase64: string;
  mimeType: string;
  gemHint?: string;
  extraNotes?: string;
}): Promise<AiAnalysisResult> {
  const ai = new GoogleGenAI({ apiKey: params.apiKey });

  // 萃取本法典中與 FTIR / 核心規則相關之精簡索引提供給模型精準引用編號
  const ftirCatalogSnippet = ALL_FTIR_SPECTRA.map(
    (s) => `${s.code}|${s.gemName}|${s.mode}|${s.treatmentLabel}|peaks:${s.keyWavenumbers.join(",")}`
  ).join("\n");

  const systemInstruction = `你是「大千珠寶鑑定法典」的頂級資深寶石鑑定顧問。
你只能嚴格依據以下經認證之國際權威鑑定機構與同儕審查學術資料進行判讀：
GIA (Gems & Gemology)、SSEF (Research Library / Facette)、Lotus Gemology (Hyperion)、Gübelin Gem Lab、AGL、AIGS、Gem-A (Journal of Gemmology, Hainschwang & Notari 2008)、RRUFF。

【核心防漏守則 — 絕對不可違反】
1. 嚴禁憑單一光譜或照片直接下「保證天然無處理」的絕對結論！
2. 面對無色／近無色鑽石，若光譜顯示 Type IIa 或天然鑽，**必須**明確提醒排查「HPHT 去色改色處理」、「CVD 退火合成（查 PL 737nm SiV⁻ 與 GLIS 層狀條紋）」與「HPHT 合成（GLIS 十字幾何色區＋長磷光）」，並列明具體還需測試哪台儀器與哪個波峰。
3. 面對紅／藍寶石，必須檢查是否可能為低溫加熱（3309+3232）、HPHT/Punsiri（2627/3032/3220）、鉛玻璃充填（Pb + 3500/2600/2250）或鈹擴散（Be 需浸液／LIBS）。
4. 面對祖母綠，必須嚴格區分無油、雪松油（2960/2927/2872 無 3050/1608）與 Opticon 環氧樹脂（3040–3060 / 1735 / 1608）以及助熔劑無水／水熱含氯合成。
5. 面對翡翠，必須區分「僅上蠟 A 貨（微弱 2920/2850）」與「B 貨注膠（3055/1730/1608 及 6000–4000 近紅外 4060/4340/4620）」，並提醒再以 UV-Vis 排查 C 貨染色。
6. 面對彩寶包裹體照片，請詳述可見的包體形態（如金紅石絲、角閃石、三相包體、雲母、馬尾包體、雪球熔蝕暈、閃光效應、弧形紋等），給出天然性、處理狀態與可能產地分析，並建議用 532/785nm 拉曼驗證包體礦物。
7. 若圖片模糊、座標軸看不清或資訊不足，請誠實標示「低（需補測）」，絕不編造不存在的波峰！
8. 全部以**繁體中文（台灣珠寶鑑定常用術語）**輸出，嚴格回傳合法 JSON，不要加上 Markdown 以外的多餘前言。

以下是本法典內建 98 張權威 FTIR 參考編號索引（若與分析相關請於 matchedFtirCodes 引用編號）：
${ftirCatalogSnippet}`;

  const userPrompt = `本次上傳檢驗類型：${MODE_LABELS[params.mode]}
鑑定師初步推測品項：${params.gemHint || "未指定，請依圖譜／影像客觀判讀"}
現場補充備註：${params.extraNotes || "無"}

請仔細讀取影像中的座標軸刻度、波峰／吸收谷位置、元素峰值、螢光紋理或顯微包裹體形態，並回傳以下 JSON 結構：
{
  "summary": "一句話總結本次判讀重點與風險等級",
  "detectedFeatures": ["條列從圖中直接讀到的波峰波數/元素/螢光/包裹體特徵"],
  "candidateGems": [
    {
      "gem": "候選寶石品項",
      "natureAndTreatment": "天然/處理/合成/仿品判斷說明",
      "confidence": "高 或 中 或 低（需補測）",
      "reasoning": "依據權威波數或包體特徵之詳細推論",
      "matchedFtirCodes": ["對應的法典 FTIR 編號，例如 DIA-T05、JAD-T03，沒有則空陣列"]
    }
  ],
  "originAssessment": "若為彩寶包裹體/EDXRF/UV-Vis 請說明可能產地與依據；不適用則填寫「本儀器單獨不判定產地，須搭配顯微包體與 EDXRF/UV-Vis」",
  "mandatoryNextChecks": ["強制防漏排查：還必須用哪台儀器測什麼特徵峰，直到全數通過才可放行"],
  "authorityReferences": ["引用之權威機構與論文（限 GIA/SSEF/Lotus/Gübelin/AGL/AIGS/Hainschwang/RRUFF）"],
  "cautionNote": "若畫面模糊、座標軸偏移或有潛在陷阱之提醒"
}`;

  const response = await ai.models.generateContent({
    model: params.model || "gemini-2.5-flash",
    contents: [
      {
        role: "user",
        parts: [
          {
            inlineData: {
              mimeType: params.mimeType || "image/jpeg",
              data: params.imageBase64,
            },
          },
          { text: userPrompt },
        ],
      },
    ],
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      temperature: 0.2,
    },
  });

  const text = response.text || "";
  const cleaned = text.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
  return JSON.parse(cleaned) as AiAnalysisResult;
}
