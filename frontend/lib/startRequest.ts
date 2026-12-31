const KEY = "legally.start";
const LIFETIME_MS = 15 * 60_000;

export function requestStart(sessionId: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ sessionId, at: Date.now() }));
  } catch {}
}

export function claimStart(sessionId: string): boolean {
  try {
    const asked = JSON.parse(localStorage.getItem(KEY) ?? "null") as { sessionId: string; at: number } | null;
    if (asked?.sessionId !== sessionId) return false;
    localStorage.removeItem(KEY);
    return Date.now() - asked.at < LIFETIME_MS;
  } catch {
    return false;
  }
}
