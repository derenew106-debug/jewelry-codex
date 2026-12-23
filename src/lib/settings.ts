import type { CodexSettings } from "@/types/codex";

const SETTINGS_KEY = "daqian_gem_codex_settings_v1";

export const DEFAULT_SETTINGS: CodexSettings = {
  geminiApiKey: "",
  geminiModel: "gemini-2.5-flash",
  theme: "light",
  operatorName: "",
  defaultFtirYAxis: "transmittance",
  branchId: "yanji",
};

export function loadCodexSettings(): CodexSettings {
  if (typeof window === "undefined") return { ...DEFAULT_SETTINGS };
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<CodexSettings>) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveCodexSettings(next: CodexSettings): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent("codex:settings-updated", { detail: next }));
}
