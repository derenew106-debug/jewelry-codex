import { FTIR_CORE_SPECTRA } from "./ftir-core";
import { FTIR_EXTENDED_SPECTRA } from "./ftir-extended";
import { REAL_FTIR_SPECTRA, type RealMeasuredFtirData } from "./real-spectra-measured";
import type { FtirSpectrumEntry, GemCategoryId } from "@/types/codex";

export const ALL_FTIR_SPECTRA: FtirSpectrumEntry[] = [
  ...FTIR_CORE_SPECTRA,
  ...FTIR_EXTENDED_SPECTRA,
];

/**
 * 查詢指定圖譜在目前顯示模式（穿透／吸光／反射）下，是否具備 100% Caltech 實驗室實測原檔。
 */
export function getMeasuredFtirMeta(
  code: string,
  yAxisMode?: "transmittance" | "absorbance" | "reflectance",
  entryMode?: FtirSpectrumEntry["mode"]
): RealMeasuredFtirData | null {
  const real = REAL_FTIR_SPECTRA[code];
  if (!real) return null;
  if (real.measureMode === "reflectance_pct") {
    if (yAxisMode === "reflectance" || (entryMode === "reflection" && yAxisMode !== "absorbance")) {
      return real;
    }
    if (!yAxisMode && entryMode === "reflection") return real;
    return null;
  }
  // transmission_abs
  if (yAxisMode === "reflectance") return null;
  return real;
}

export const GEM_CATEGORY_LABELS: Record<GemCategoryId, string> = {
  diamond: "鑽石 Diamond",
  ruby: "紅寶石 Ruby",
  sapphire: "藍寶石 Sapphire",
  emerald: "祖母綠 Emerald",
  jadeite: "翡翠 Jadeite",
  spinel: "尖晶石 Spinel",
  tourmaline: "帕拉伊巴 / 碧璽",
  alexandrite: "亞歷山大變色石",
  pearl: "珍珠 Pearl",
  quartz: "水晶 / 石英 / 玉髓",
  nephrite: "和田玉 / 軟玉",
  garnet: "石榴石族 Garnet",
  other_colored: "其他高頻彩寶",
  organic_jade: "高價玉石 / 有機寶石",
};

/** 經典四宮格對照組（模擬實驗室標準教材四圖並排對比） */
export const FTIR_QUAD_PRESETS: Array<{
  id: string;
  label: string;
  codes: [string, string, string, string];
  ranges: Array<[number, number]>; // [maxWn, minWn]
  yModes: Array<"transmittance" | "reflectance">;
}> = [
  {
    id: "jadeite-quad",
    label: "翡翠四宮格（A貨 / B貨環氧 / A貨上蠟 / 硬玉反射指紋區）",
    codes: ["JAD-T01", "JAD-T03", "JAD-T02", "JAD-R01"],
    ranges: [[4000, 2000], [4000, 2000], [4000, 2000], [1600, 400]],
    yModes: ["transmittance", "transmittance", "transmittance", "reflectance"],
  },
  {
    id: "diamond-quad",
    label: "鑽石四宮格（天然 IaAB / Type IIa / 輻照退火 H1b·H1c / CVD 3123）",
    codes: ["DIA-T01", "DIA-T05", "DIA-T09", "DIA-T10"],
    ranges: [[6000, 1000], [6000, 1000], [6000, 1000], [6000, 1000]],
    yModes: ["transmittance", "transmittance", "transmittance", "transmittance"],
  },
  {
    id: "corundum-quad",
    label: "紅藍寶四宮格（無燒高嶺石 / 無燒水鋁石 / 有燒 3309 / 鉛玻璃充填）",
    codes: ["COR-T03", "COR-T01", "COR-T05", "COR-T08"],
    ranges: [[4000, 1500], [4000, 1500], [4000, 1500], [4000, 1500]],
    yModes: ["transmittance", "transmittance", "transmittance", "transmittance"],
  },
  {
    id: "emerald-quad",
    label: "祖母綠四宮格（無油天然 / 雪松油 / Opticon 環氧樹脂 / 助熔劑合成）",
    codes: ["EME-T01", "EME-T03", "EME-T04", "EME-T06"],
    ranges: [[6000, 2000], [4000, 2000], [4000, 2000], [6000, 2000]],
    yModes: ["transmittance", "transmittance", "transmittance", "transmittance"],
  },
  {
    id: "amethyst-nephrite-quad",
    label: "紫水晶＆和田玉四宮格（天然紫晶 3595 / 合成紫晶 3543 / 和田白玉 / 碧玉）",
    codes: ["QTZ-T01", "QTZ-T02", "NEP-T01", "NEP-T02"],
    ranges: [[4000, 2000], [4000, 2000], [5500, 2000], [4000, 2000]],
    yModes: ["transmittance", "transmittance", "transmittance", "transmittance"],
  },
];

// 確定性微小儀器熱雜訊（模擬真實 Nicolet/Bruker 掃描質感，不跳動）
function microNoise(wn: number, seed: number): number {
  const s = Math.sin(wn * 0.173 + seed * 1.91) * 0.5 + Math.sin(wn * 0.431 + seed * 3.7) * 0.35 + Math.cos(wn * 0.89 + seed) * 0.15;
  return s * 0.008;
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function pseudoVoigt(wn: number, pos: number, width: number): number {
  const dx = wn - pos;
  const w = Math.max(5, width);
  const g = Math.exp(-0.5 * Math.pow(dx / (w * 0.68), 2));
  const l = 1 / (1 + Math.pow(dx / w, 2));
  return 0.62 * g + 0.38 * l;
}

/**
 * 真實寶石實驗室 FTIR 物理光譜合成引擎：
 * - 穿透模式（%T）：真實呈現厚實寶石的「全吸收貼底歸零谷（0%）＋ 中間拱起透光山丘（Transmission Window）＋ 處理/樹脂切口」
 *   （完全對齊翡翠 A 貨圓滑透光山丘、B 貨 3055-2850 深切歸零、A 貨上蠟 2920/2850 雙牙切口、鑽石雙聲子深谷、祖母綠 3600 水谷）
 * - 反射模式（%R）：真實呈現鏡面反射 Reststrahlen 不對稱 Kramers-Kronig 波動（對齊翡翠 1600-400 指紋區）
 */
export function generateSyntheticFtirCurve(
  entry: FtirSpectrumEntry,
  options: {
    minWavenumber: number;
    maxWavenumber: number;
    step?: number;
    yAxisMode: "transmittance" | "absorbance" | "reflectance";
  }
): Array<{ x: number; y: number }> {
  // 優先使用 Caltech Mineral Spectroscopy Server 真實實驗室實測原始數據！
  const real = getMeasuredFtirMeta(entry.code, options.yAxisMode, entry.mode);
  if (real && real.points.length > 10) {
    const out: Array<{ x: number; y: number }> = [];
    for (const [wn, rawVal] of real.points) {
      if (wn > options.maxWavenumber || wn < options.minWavenumber) continue;
      if (real.measureMode === "reflectance_pct") {
        const y =
          options.yAxisMode === "absorbance"
            ? Number(((rawVal / 100) * 1.9).toFixed(3))
            : Number(Math.max(0, Math.min(100, rawVal)).toFixed(2));
        out.push({ x: wn, y });
      } else {
        // transmission_abs: rawVal 為實測吸光度 Abs
        if (options.yAxisMode === "absorbance") {
          out.push({ x: wn, y: Number(Math.min(2.0, Math.max(0, rawVal)).toFixed(3)) });
        } else {
          // Beer-Lambert 精確物理轉換：%T = 100 * 10^(-Abs)
          const pctT = Math.max(0, Math.min(100, 100 * Math.pow(10, -Math.max(0, rawVal))));
          out.push({ x: wn, y: Number(pctT.toFixed(2)) });
        }
      }
    }
    // 若實測穿透檔案低波數端已進入晶格全吸收區（如綠柱石 <1801 cm⁻¹），補齊至 minWavenumber 之貼底飽和線
    if (
      real.measureMode === "transmission_abs" &&
      out.length > 0 &&
      real.minX > options.minWavenumber &&
      real.minX <= 2050
    ) {
      const satVal = options.yAxisMode === "absorbance" ? 2.0 : 0;
      const lastX = out[out.length - 1].x;
      for (let wn = Math.floor(lastX) - 40; wn >= options.minWavenumber; wn -= 40) {
        out.push({ x: wn, y: satVal });
      }
      if (out[out.length - 1].x > options.minWavenumber) {
        out.push({ x: options.minWavenumber, y: satVal });
      }
    }
    if (out.length >= 10) return out;
  }

  const step = options.step ?? 5;
  const seed = entry.code.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const pts: Array<{ x: number; y: number }> = [];

  const isJadeiteTrans =
    entry.gemCategory === "jadeite" && entry.mode !== "reflection" && options.yAxisMode !== "reflectance";
  const isEmeraldTrans =
    entry.gemCategory === "emerald" && entry.mode !== "reflection" && options.yAxisMode !== "reflectance";
  const isDiamondTrans =
    entry.gemCategory === "diamond" && entry.mode !== "reflection" && options.yAxisMode !== "reflectance";
  const isReflection =
    options.yAxisMode === "reflectance" || (entry.mode === "reflection" && options.yAxisMode !== "absorbance");

  for (let wn = options.maxWavenumber; wn >= options.minWavenumber; wn -= step) {
    let transmittance = 0.85; // 0.0 (完全吸收貼底) ~ 1.0 (高穿透)

    if (isReflection) {
      // === 鏡面反射（Specular Reflectance / Reststrahlen 不對稱波形） ===
      if (entry.code === "JAD-R01" || entry.code === "JAD-R02") {
        // 對齊真實翡翠指紋區 1600-400 cm⁻¹ 鏡面反射（1250 高峰急墜至 1100 谷 + 990/680/640/540/470）
        const shift = entry.code === "JAD-R02" ? -14 : 0;
        let r = 0.45 * sigmoid((wn - 1180) / 140) + 0.08;
        r += 0.48 * pseudoVoigt(wn, 1255 + shift, 55);
        r -= 0.46 * pseudoVoigt(wn, 1085 + shift, 58);
        r += 0.20 * pseudoVoigt(wn, 990 + shift, 34);
        r += 0.14 * pseudoVoigt(wn, 855 + shift, 45);
        r += 0.30 * pseudoVoigt(wn, 745 + shift, 55);
        r += 0.54 * pseudoVoigt(wn, 678 + shift, 28);
        r += 0.48 * pseudoVoigt(wn, 635 + shift, 22);
        r -= 0.22 * pseudoVoigt(wn, 585 + shift, 26);
        r += 0.16 * pseudoVoigt(wn, 545 + shift, 20);
        r += 0.14 * pseudoVoigt(wn, 480 + shift, 22);
        r += 0.16 * pseudoVoigt(wn, 420 + shift, 20);
        // 高波數 >1600 維持穩定反射基線
        if (wn > 1600) {
          r = 0.56 - 0.04 * Math.min(1, (wn - 1600) / 4000);
        }
        const yVal = Math.max(2, Math.min(98, (r + microNoise(wn, seed)) * 96));
        pts.push({ x: wn, y: Number(yVal.toFixed(2)) });
        continue;
      }

      // 通用鏡面反射 / DRIFTS（帶輕微 K-K 不對稱前肩與後谷）
      let r = 0.16;
      for (const p of entry.peaks) {
        const v = pseudoVoigt(wn, p.pos, p.width);
        // 鏡面反射在晶格低波數區 (<1600) 常帶高波數斜肩與低波數淺谷
        const kkDip = p.pos < 1600 ? -0.18 * p.intensity * pseudoVoigt(wn, p.pos - p.width * 1.15, p.width * 0.9) : 0;
        r += p.intensity * 0.72 * v + kkDip;
      }
      const clampedR = Math.max(0.02, Math.min(0.98, r + microNoise(wn, seed)));
      const yOut =
        options.yAxisMode === "absorbance"
          ? Number((clampedR * 1.9).toFixed(3))
          : Number((clampedR * 100).toFixed(2));
      pts.push({ x: wn, y: yOut });
      continue;
    }

    // === 穿透光譜真實物理模型（以吸光度 A = -log10(T) 合成再轉成真實 %T 透光山丘！） ===
    if (isJadeiteTrans) {
      // 完全復刻真實翡翠紅外穿透光譜（參考使用者提供的標準翡翠四宮格！）
      // 1. 4000–3750 高透；3680–3220 結構水/OH 寬大貼底全吸收谷（T→0）
      // 2. 3180–2250 拱起為圓滑透光山丘（山頂 ~2720，右側 ~2360 微凹/小肩）
      // 3. <2220 硬玉晶格全吸收急墜貼底（T=0）
      // 4. 6000–4000 近紅外高穿透（B 貨於 4060 / 4340 / 4620 呈現清晰吸收谷）
      const upperPass = sigmoid((wn - 3695) / 34); // >3700 高透
      const windowRise = sigmoid((wn - 3140) / 85); // 從 3200 開始緩緩爬升起山丘（左側 3200→2750 上坡）
      const windowLeft = 1 - windowRise; // 在 3150 以下為 1，以上遞減
      const latticeCutoff = sigmoid((wn - 2245) / 26); // <2220 急墜歸零

      // 構造圓滑非對稱透光山丘（山頂在 2720，2450 處微降再於 2350 有空氣 CO2 細微結構）
      const hill =
        windowLeft *
        latticeCutoff *
        (0.94 * Math.exp(-Math.pow((wn - 2700) / 355, 2)) +
          0.32 * Math.exp(-Math.pow((wn - 2370) / 145, 2)));

      // 近紅外高透區 (>3700)
      const nirPlateau = upperPass * (0.86 + 0.08 * Math.exp(-Math.pow((wn - 3920) / 260, 2)));
      let baseT = Math.min(0.96, Math.max(0.0, nirPlateau + hill));

      // 空氣 CO2 在 2355 cm⁻¹ 微細雙齒（真實儀器常見）
      baseT *= 1 - 0.06 * pseudoVoigt(wn, 2355, 16);

      if (entry.code === "JAD-T01") {
        // 天然 A 貨：完全光滑無缺口的透光大山丘！
        transmittance = baseT;
      } else if (entry.code === "JAD-T02") {
        // A 貨僅上蠟（對齊左下圖）：3055 完全光滑無缺口！僅在 2920 與 2850 切下「兩道銳利細窄雙牙」直觸底部！
        let waxAbs = 0;
        waxAbs += 2.6 * pseudoVoigt(wn, 2920, 15);
        waxAbs += 2.4 * pseudoVoigt(wn, 2850, 14);
        transmittance = baseT * Math.exp(-waxAbs);
      } else if (entry.code === "JAD-T03" || entry.code === "JAD-T05") {
        // B 貨 / B+C 貨環氧樹脂（對齊右上圖）：
        // 3055/3037 切出深銳 V 谷（3020 微起小尖峰），緊接著 2975–2845 整片寬深切到貼底歸零！
        // 且近紅外 4060 / 4340 / 4620 / 4680 呈現清楚 B 貨過頻吸收谷
        let resinAbs = 0;
        resinAbs += 1.75 * pseudoVoigt(wn, 3055, 16);
        resinAbs += 1.25 * pseudoVoigt(wn, 3037, 15);
        resinAbs += 4.2 * pseudoVoigt(wn, 2962, 24);
        resinAbs += 5.2 * pseudoVoigt(wn, 2925, 32);
        resinAbs += 4.4 * pseudoVoigt(wn, 2870, 26);
        // 近紅外 B 貨王牌峰（6000–4000 區）
        resinAbs += 0.58 * pseudoVoigt(wn, 4060, 26);
        resinAbs += 0.45 * pseudoVoigt(wn, 4340, 32);
        resinAbs += 0.40 * pseudoVoigt(wn, 4620, 26);
        resinAbs += 0.25 * pseudoVoigt(wn, 4680, 24);
        transmittance = baseT * Math.exp(-resinAbs);
      } else if (entry.code === "JAD-T04") {
        // 非環氧壓克力/聚苯乙烯 B 貨：2960-2850 寬深切底 + 3080/3060/3026 鋸齒 + 4350 NIR
        let polyAbs = 0;
        polyAbs += 1.4 * pseudoVoigt(wn, 3080, 14);
        polyAbs += 1.5 * pseudoVoigt(wn, 3060, 14);
        polyAbs += 1.3 * pseudoVoigt(wn, 3026, 14);
        polyAbs += 4.6 * pseudoVoigt(wn, 2955, 28);
        polyAbs += 3.8 * pseudoVoigt(wn, 2855, 24);
        polyAbs += 0.42 * pseudoVoigt(wn, 4350, 34);
        transmittance = baseT * Math.exp(-polyAbs);
      } else {
        transmittance = baseT;
      }
    } else if (isDiamondTrans) {
      // === 真實鑽石穿透曲線（GIA Breeding & Shigley 2009）：
      //     高波數微緩坡 ＋ 2665–1800 階梯狀雙聲子強吸收谷（2500 肩 → 2155 深谷 → 2025 貼底谷 → 1975 折肩）
      //     ＋ 1332–1000 單聲子氮區（Type IIa 全平，IaAB 於 1282/1175/1368 強吸收） ===
      let abs = 0.08 + 0.04 * Math.max(0, (wn - 4000) / 2000);
      // 鑽石本徵三聲子微弱起伏（3900–2800 區間實測微坡）
      abs += 0.07 * pseudoVoigt(wn, 3550, 160) + 0.05 * pseudoVoigt(wn, 3260, 130);
      // 鑽石本徵雙聲子（2665–1800 經典階梯深雙谷）
      abs += 0.92 * pseudoVoigt(wn, 2500, 88);
      abs += 1.85 * pseudoVoigt(wn, 2155, 92);
      abs += 2.65 * pseudoVoigt(wn, 2025, 82);
      abs += 0.82 * pseudoVoigt(wn, 1975, 42);
      abs += 0.38 * pseudoVoigt(wn, 1835, 55);

      // 疊加各類型氮/硼/氫/輻照/CVD 特徵峰
      for (const p of entry.peaks) {
        const w = p.pos === 3123 || p.pos === 3107 ? Math.min(12, p.width) : p.width;
        abs += p.intensity * 2.25 * pseudoVoigt(wn, p.pos, w);
      }
      transmittance = Math.exp(-abs);
    } else if (isEmeraldTrans) {
      // === 真實天然／合成祖母綠穿透光譜模型（嚴格依 GIA Johnson 1999 & Wood & Nassau 1968）：
      // 1. 綠柱石晶格過頻於 <2320 cm⁻¹ 徹底飽和全吸收貼底（T = 0%）
      // 2. 天然與水熱祖母綠：
      //    - 3960–3320 cm⁻¹ 整片寬深結構水全吸收貼底（T → 0%，絕非窄縫！）
      //    - 3280–2420 cm⁻¹ 拱起為核心「黃金透光山丘」（高鹼型於 3230/3160 帶小肩，2359 有細銳 CO₂ 針）
      //    - 5520–5060 cm⁻¹ 近紅外強烈通道水合頻深谷（5270 主谷直落近底；高鹼型伴 5108 強肩谷；5450/5590 細峰）
      //    - 4950–4020 cm⁻¹ 近紅外拱起透光台地（~4420 綠柱石弱過頻淺凹）
      //    - 無油時 3100–2800 山坡完全乾淨無有機切口！雪松油在 2960/2927/2872 切三道銳谷；Opticon 多切 3055/3040 苯環銳谷！
      // 3. 助熔劑法合成（EME-T06）：無通道水 → 5520–5060 與 3960–3320 皆不掉底，6000–2420 維持高透平坡，僅 <2320 晶格急墜！
      const latticeCut = sigmoid((wn - 2310) / 26);

      if (entry.code === "EME-T06") {
        // 助熔劑法合成祖母綠（無水鐵證：僅綠柱石晶格 2310 截止＋2800-2500 微弱本體過頻肩）
        let baseT = (0.88 - 0.04 * Math.max(0, (wn - 4000) / 2000)) * latticeCut;
        let berylMinor =
          0.12 * pseudoVoigt(wn, 2790, 48) +
          0.16 * pseudoVoigt(wn, 2670, 52) +
          0.18 * pseudoVoigt(wn, 2480, 45);
        transmittance = baseT * Math.exp(-berylMinor);
      } else {
        // 天然＆水熱祖母綠共用真實綠柱石雙透光窗骨架：
        // 窗 A：3280–2400 中紅外透光山丘（檢油／膠核心視窗）
        // 窗 B：5020–4020 近紅外透光台地 ＋ 6000–5520 上端透光區
        const midWindowLeft = 1 - sigmoid((wn - 3285) / 52); // 3320 以上急降至水飽和區
        const midHill =
          midWindowLeft *
          latticeCut *
          (0.84 * Math.exp(-Math.pow((wn - 2840) / 340, 2)) +
            0.44 * Math.exp(-Math.pow((wn - 2520) / 170, 2)));

        // 近紅外台地（>3950 爬升上來）
        const nirRise = sigmoid((wn - 3965) / 38);
        let nirBase = nirRise * (0.86 - 0.06 * Math.max(0, (wn - 5400) / 600));
        // 綠柱石近紅外 4420/4250 柔和微吸收
        nirBase *= Math.exp(-0.18 * pseudoVoigt(wn, 4420, 120) - 0.14 * pseudoVoigt(wn, 4220, 80));

        // 5520–5060 近紅外強烈通道水合頻群（5270 主深谷 + 5450/5590 伴谷；高鹼 EME-T02 強化 5108）
        const isHighAlkali = entry.code === "EME-T02";
        const nirWaterAbs =
          3.4 * pseudoVoigt(wn, 5270, 56) +
          (isHighAlkali ? 2.4 : 0.75) * pseudoVoigt(wn, 5108, 46) +
          0.95 * pseudoVoigt(wn, 5450, 38) +
          0.45 * pseudoVoigt(wn, 5590, 32);
        nirBase *= Math.exp(-nirWaterAbs);

        let baseT = Math.min(0.92, Math.max(0, midHill + nirBase));

        // 天然綠柱石本體於 3230/3160（高鹼更明顯）及 2359 CO2 通道針與 2670 輕微過頻肩
        let hostMinor =
          0.16 * pseudoVoigt(wn, 2675, 42) +
          0.12 * pseudoVoigt(wn, 2465, 34) +
          (isHighAlkali ? 0.55 : 0.20) * pseudoVoigt(wn, 3230, 24) +
          (isHighAlkali ? 0.48 : 0.15) * pseudoVoigt(wn, 3160, 22) +
          1.35 * pseudoVoigt(wn, 2359, 12);

        // 疊加充填劑（雪松油／Opticon 環氧／石蠟）或水熱含氯尖峰
        let featAbs = hostMinor;
        for (const p of entry.peaks) {
          if (p.pos === 5270 || p.pos === 5108 || p.pos === 3694 || p.pos === 3598 || p.pos === 2359) {
            continue;
          }
          // 油／膠 C-H 峰與水熱氯峰必須呈現真實銳利向下切口
          const sharpW = p.pos >= 2600 && p.pos <= 3100 ? Math.min(18, p.width) : p.width;
          featAbs += p.intensity * 2.8 * pseudoVoigt(wn, p.pos, sharpW);
        }
        transmittance = baseT * Math.exp(-featAbs);
      }
    } else if (entry.code === "COR-T08") {
      // === 鉛玻璃充填紅寶石真實穿透曲線（GIA/AIGS）：
      //     玻璃網絡使 <2600 提前大幅吸收跌落，並在 ~3500 呈現寬廣玻璃 OH 凹槽 ===
      const glassCut = sigmoid((wn - 2280) / 120);
      let baseT = 0.84 * glassCut;
      const glassAbs =
        1.45 * pseudoVoigt(wn, 3490, 210) +
        0.95 * pseudoVoigt(wn, 2620, 175) +
        0.55 * pseudoVoigt(wn, 2920, 95);
      transmittance = baseT * Math.exp(-glassAbs);
    } else {
      // === 剛玉、尖晶石、碧璽、亞歷山大、紫水晶、和田玉等真實透光視窗模型 ===
      const cut = entry.saturationBelow ? sigmoid((wn - entry.saturationBelow) / 48) : 1;
      // 真實儀器隨波數有溫和基線斜率（剛玉於 2200→1550 漸降貼底）
      let baseT = (0.86 - 0.05 * Math.max(0, (wn - 4000) / 2000)) * cut;

      if (entry.baselineHint === "broad_water") {
        baseT *= Math.exp(-2.1 * pseudoVoigt(wn, 3420, 210));
      }

      let featAbs = 0;
      for (const p of entry.peaks) {
        // 剛玉 3309/3232/3185/3161/3697/3620 在實機上極細銳利
        const w =
          (entry.gemCategory === "ruby" || entry.gemCategory === "sapphire") && p.width <= 18
            ? Math.min(11, p.width)
            : p.width;
        featAbs += p.intensity * 2.25 * pseudoVoigt(wn, p.pos, w);
      }
      transmittance = baseT * Math.exp(-featAbs);
    }

    // 加上微細真實儀器掃描質感並夾緊 0~1（貼底處雜訊收斂為 0）
    const cleanT = Math.max(0, Math.min(0.98, transmittance + microNoise(wn, seed) * Math.min(1, transmittance * 4)));

    if (options.yAxisMode === "absorbance") {
      // A = -log10(T)，貼底時封頂於 2.0 Abs
      const absVal = Math.min(2.0, -Math.log10(Math.max(0.01, cleanT)));
      pts.push({ x: wn, y: Number(absVal.toFixed(3)) });
    } else {
      // %T：0 ~ 100%（貼底=0%，透光山丘向上拱起，完全對齊真實儀器螢幕！）
      pts.push({ x: wn, y: Number((cleanT * 100).toFixed(2)) });
    }
  }

  return pts;
}

/**
 * 波數反查引擎：輸入儀器測到的一組波數（如 "3309 3232" 或 "3055, 4060"），
 * 計算與 98 張標準圖譜的命中分數（容許誤差 ±25 cm⁻¹）並排序。
 */
export function matchByWavenumbers(
  inputText: string,
  candidates: FtirSpectrumEntry[] = ALL_FTIR_SPECTRA,
  tolerance = 25
): Array<{ entry: FtirSpectrumEntry; matchedPeaks: number[]; score: number }> {
  const nums = (inputText.match(/\d{3,4}/g) || [])
    .map((n) => Number(n))
    .filter((n) => n >= 400 && n <= 6500);
  if (nums.length === 0) return [];

  const results: Array<{ entry: FtirSpectrumEntry; matchedPeaks: number[]; score: number }> = [];

  for (const entry of candidates) {
    const refPositions = [
      ...entry.keyWavenumbers,
      ...entry.peaks.map((p) => p.pos),
    ];
    const matched: number[] = [];
    let score = 0;

    for (const q of nums) {
      let bestDist = Infinity;
      let hitDiagnostic = false;
      for (const p of entry.peaks) {
        const d = Math.abs(p.pos - q);
        if (d < bestDist) {
          bestDist = d;
          hitDiagnostic = Boolean(p.diagnostic);
        }
      }
      for (const kw of refPositions) {
        const d = Math.abs(kw - q);
        if (d < bestDist) bestDist = d;
      }

      if (bestDist <= tolerance) {
        matched.push(q);
        score += (hitDiagnostic ? 2.2 : 1.2) * (1 - bestDist / (tolerance * 1.6));
      }
    }

    if (matched.length > 0) {
      results.push({ entry, matchedPeaks: matched, score });
    }
  }

  return results.sort((a, b) => b.score - a.score);
}
