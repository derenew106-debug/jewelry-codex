import rawBook190 from "../../public/data/ftir-book-190.json";
import type { FtirSpectrumEntry, GemCategoryId, NatureTag, SpectralPeak } from "@/types/codex";

interface RawBookEntry {
  code: string;
  bookNo: number;
  page: number;
  chapterNo: number;
  chapter: string;
  chapterShort: string;
  section: string;
  gemName: string;
  color: string;
  shape: string;
  nature: string;
  treatmentLabel: string;
  gemCategory: string;
  mode: string;
  hasReflection: boolean;
  reflectionRange: string;
  reflectionPeaks: number[];
  reflectionSummary: string;
  hasTransmission: boolean;
  transmissionRange: string;
  transmissionPeaks: number[];
  transmissionSummary: string;
  allPeaks: number[];
  gemParams: string;
  photoPath: string;
  sourceFile: string;
  sourceBook: string;
}

const VALID_CATEGORIES = new Set<GemCategoryId>([
  "diamond",
  "ruby",
  "sapphire",
  "emerald",
  "jadeite",
  "spinel",
  "tourmaline",
  "alexandrite",
  "pearl",
  "quartz",
  "nephrite",
  "garnet",
  "other_colored",
  "organic_jade",
]);

const VALID_NATURES = new Set<NatureTag>(["natural", "treated", "synthetic", "simulant"]);

function normalizeCategory(raw: string): GemCategoryId {
  return VALID_CATEGORIES.has(raw as GemCategoryId)
    ? (raw as GemCategoryId)
    : "other_colored";
}

function normalizeNature(raw: string): NatureTag {
  return VALID_NATURES.has(raw as NatureTag) ? (raw as NatureTag) : "natural";
}

/** 判斷是否為常見高診斷權重波數（如鑽石 Ia/IIa、剛玉 3309、樹脂/充蠟 2920/2850/1735） */
function isDiagnosticPeak(pos: number, mode: "reflection" | "transmission"): boolean {
  if (mode === "transmission") {
    if (pos >= 3295 && pos <= 3320) return true; // 剛玉 3309 OH
    if ((pos >= 2910 && pos <= 2940) || (pos >= 2845 && pos <= 2870)) return true; // 油/蠟/有機 CH
    if (pos >= 1720 && pos <= 1750) return true; // 樹脂/環氧酯基
    if (pos >= 3570 && pos <= 3720) return true; // 水晶/翡翠/B貨 OH
  } else {
    if (pos >= 1275 && pos <= 1290) return true; // 鑽石 A-center
    if (pos >= 1358 && pos <= 1378) return true; // 鑽石 platelet
    if (pos >= 1165 && pos <= 1190) return true; // 水晶/玉髓 Si-O
    if (pos >= 455 && pos <= 525) return true; // 剛玉/尖晶石強晶格峰
  }
  return false;
}

function buildPeaks(
  wavenumbers: number[],
  mode: "reflection" | "transmission"
): SpectralPeak[] {
  const unique = Array.from(new Set(wavenumbers.filter((w) => w >= 400 && w <= 6000))).sort(
    (a, b) => b - a
  );
  return unique.map((pos, idx) => {
    const diag = isDiagnosticPeak(pos, mode);
    const width = mode === "reflection" ? (pos < 1300 ? 28 : 22) : pos > 3000 ? 20 : 18;
    const baseIntensity = diag ? 0.92 : idx < 3 ? 0.78 : 0.6;
    return {
      pos,
      intensity: baseIntensity,
      width,
      label: `${pos} cm⁻¹`,
      diagnostic: diag,
    };
  });
}

function guessBaselineHint(
  category: GemCategoryId,
  mode: "reflection" | "transmission"
): FtirSpectrumEntry["baselineHint"] {
  if (mode === "reflection") return "silicate_reflection";
  if (category === "diamond") return "diamond_intrinsic";
  if (category === "emerald") return "beryl_water";
  if (category === "pearl" || category === "organic_jade") return "carbonate";
  return "flat";
}

function buildBook190Entries(): FtirSpectrumEntry[] {
  const out: FtirSpectrumEntry[] = [];
  const items = rawBook190 as RawBookEntry[];

  for (const item of items) {
    const gemCategory = normalizeCategory(item.gemCategory);
    const nature = normalizeNature(item.nature);
    const reflPeaks = (item.reflectionPeaks || []).filter((w) => w >= 400 && w <= 6000);
    const transPeaks = (item.transmissionPeaks || []).filter((w) => w >= 400 && w <= 6000);
    const hasBoth = item.hasReflection && reflPeaks.length > 0 && item.hasTransmission && transPeaks.length > 0;

    if (item.hasReflection && reflPeaks.length > 0) {
      out.push({
        code: hasBoth ? `${item.code}-R` : item.code,
        gemCategory,
        gemName: item.gemName,
        title: `實拍#${String(item.bookNo).padStart(3, "0")} ${item.gemName}（${item.color}）· 反射`,
        mode: "reflection",
        nature,
        treatmentLabel: item.treatmentLabel || "實拍建檔",
        keyWavenumbers: Array.from(new Set(reflPeaks)).sort((a, b) => b - a),
        peaks: buildPeaks(reflPeaks, "reflection"),
        saturationBelow: null,
        baselineHint: guessBaselineHint(gemCategory, "reflection"),
        interpretation: item.reflectionSummary || `${item.gemName} 紅外反射實拍圖譜（p.${item.page}）`,
        antiOversightWarning: item.gemParams || "請搭配實拍圖譜照片與顯微特徵覆核。",
        authoritySource: `《寶玉石紅外光譜實例分析》p.${item.page}（§${item.section}）`,
        sourceUrl: "",
        photoPath: item.photoPath,
        bookNo: item.bookNo,
        sourceKind: "book190",
        gemParams: item.gemParams,
      });
    }

    if (item.hasTransmission && transPeaks.length > 0) {
      out.push({
        code: hasBoth ? `${item.code}-T` : item.code,
        gemCategory,
        gemName: item.gemName,
        title: `實拍#${String(item.bookNo).padStart(3, "0")} ${item.gemName}（${item.color}）· 透射`,
        mode: "transmission",
        nature,
        treatmentLabel: item.treatmentLabel || "實拍建檔",
        keyWavenumbers: Array.from(new Set(transPeaks)).sort((a, b) => b - a),
        peaks: buildPeaks(transPeaks, "transmission"),
        saturationBelow: gemCategory === "diamond" ? null : 1800,
        baselineHint: guessBaselineHint(gemCategory, "transmission"),
        interpretation: item.transmissionSummary || `${item.gemName} 紅外透射實拍圖譜（p.${item.page}）`,
        antiOversightWarning: item.gemParams || "請搭配實拍圖譜照片與顯微特徵覆核。",
        authoritySource: `《寶玉石紅外光譜實例分析》p.${item.page}（§${item.section}）`,
        sourceUrl: "",
        photoPath: item.photoPath,
        bookNo: item.bookNo,
        sourceKind: "book190",
        gemParams: item.gemParams,
      });
    }
  }

  return out;
}

/** 190 筆實拍圖譜轉換後的 266 個可比對光譜通道（184 反射 + 82 透射） */
export const FTIR_BOOK_190_ENTRIES: FtirSpectrumEntry[] = buildBook190Entries();
