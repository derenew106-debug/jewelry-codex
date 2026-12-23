import Dexie, { type Table } from "dexie";
import type { LabReferenceItem } from "@/types/codex";

class CodexDatabase extends Dexie {
  references!: Table<LabReferenceItem, number>;

  constructor() {
    super("DaQianGemCodexDB_v1");
    this.version(1).stores({
      references: "++id, createdAt, sampleCode, gemName, instrument, nature",
    });
  }
}

export const codexDb = new CodexDatabase();

/**
 * 解析自家儀器匯出的 .csv / .txt / .dpt 兩欄光譜檔（波數, 強度）
 * 自動相容逗號、Tab、空白分隔與表頭註解列（# 或文字開頭）。
 */
export function parseSpectrumTextFile(rawText: string): Array<[number, number]> {
  const lines = rawText.split(/\r?\n/);
  const points: Array<[number, number]> = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith(";")) continue;
    const parts = trimmed.split(/[\s,;]+/).filter(Boolean);
    if (parts.length < 2) continue;
    const x = Number(parts[0]);
    const y = Number(parts[1]);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      points.push([x, y]);
    }
  }
  // 依波數由大到小排序（符合 FTIR 6000 → 400 慣例）
  if (points.length > 2) {
    points.sort((a, b) => b[0] - a[0]);
  }
  // 若點數過多（如 >1200 點），均勻降採樣確保前端渲染流暢
  if (points.length > 1000) {
    const stride = Math.ceil(points.length / 900);
    return points.filter((_, idx) => idx % stride === 0);
  }
  return points;
}
