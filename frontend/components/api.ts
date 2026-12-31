import { PlainError } from "@/lib/errors";
import { getAccessToken } from "@/lib/supabase";

export const SIGN_IN_ENDED = "legally:sign-in-ended";

const NOT_RESPONDING = "The service isn’t responding right now. Please try again in a minute.";

const BY_STATUS: Record<number, string> = {
  401: "Your sign-in has ended, so this didn’t go through.",
  403: "Your account can’t open this.",
  404: "This couldn’t be found.",
  413: "That is too much to send in one go. Please shorten it or use a smaller file.",
  429: "That was a lot of requests in a short time. Please wait a minute and try again.",
};

function reasonFor(status: number, detail: unknown): string {
  if (status !== 401 && typeof detail === "string" && detail.trim()) return detail;
  return BY_STATUS[status] ?? (status >= 500 ? NOT_RESPONDING : "That couldn’t be done. Please try again.");
}

export async function authHeaders(): Promise<Record<string, string>> {
  const token = await getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  let raw: string;
  try {
    res = await fetch(url, { ...init, headers: { ...init.headers, ...(await authHeaders()) } });
    raw = await res.text();
  } catch {
    throw new PlainError(
      navigator.onLine
        ? "The connection dropped before this finished. Please check your internet and try again."
        : "You seem to be offline. Please check your internet and try again.",
    );
  }

  let data: any = null;
  try {
    data = JSON.parse(raw);
  } catch {}

  if (!res.ok) {
    if (res.status === 401) window.dispatchEvent(new Event(SIGN_IN_ENDED));
    throw new PlainError(reasonFor(res.status, data?.detail));
  }
  if (!data || typeof data !== "object") {
    console.error(`Unreadable reply from ${url}`);
    throw new PlainError("The reply didn’t come through properly. Please try again.");
  }
  return data as T;
}

export function getJson<T = any>(url: string): Promise<T> {
  return request<T>(url);
}

export function deleteJson<T = any>(url: string): Promise<T> {
  return request<T>(url, { method: "DELETE" });
}

export function postJson<T = any>(url: string, body: unknown, method: "POST" | "PATCH" = "POST"): Promise<T> {
  return request<T>(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function postForm<T = any>(url: string, form: FormData): Promise<T> {
  return request<T>(url, { method: "POST", body: form });
}
