const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

/**
 * 補上靜態部署子路徑前綴（如 GitHub Pages 的 /jewelry-codex），確保 /data/* 資源在子路徑與本機開發皆不會 404
 */
export function withBasePath(path: string): string {
  if (!path) return path;
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (!BASE_PATH) return normalized;
  if (normalized.startsWith(`${BASE_PATH}/`) || normalized === BASE_PATH) return normalized;
  return `${BASE_PATH}${normalized}`;
}
