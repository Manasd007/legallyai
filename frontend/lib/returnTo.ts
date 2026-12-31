const KEY = "legally.return";
const LIFETIME_MS = 60 * 60_000;
const START = "/workspace/assess";

export function safePath(raw: string | null): string {
  if (!raw?.startsWith("/")) return START;
  try {
    const url = new URL(raw, window.location.origin);
    if (url.origin === window.location.origin) return url.pathname + url.search;
  } catch {}
  return START;
}

export function rememberReturn(to: string) {
  try {
    if (to.includes("?")) localStorage.setItem(KEY, JSON.stringify({ to, at: Date.now() }));
    else localStorage.removeItem(KEY);
  } catch {}
}

export function forgetReturn() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

export function takeReturn(): string | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as { to: string; at: number } | null;
    forgetReturn();
    return kept && Date.now() - kept.at < LIFETIME_MS ? safePath(kept.to) : null;
  } catch {
    return null;
  }
}
