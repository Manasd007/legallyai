"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { deleteJson, getJson, postJson } from "@/components/api";
import { useAuth } from "@/components/auth";
import { MatterRow } from "@/components/MatterRow";
import { MATTER_SAVED, MATTER_STARTED, useSession } from "@/components/session";
import { plainly } from "@/lib/errors";

const DRAFT_TTL_MS = 150_000;

type SessionItem = {
  session_id: string;
  title: string | null;
  updated_at: string;
  tools: string[];
  conversation_count: number;
  pending?: boolean;
  expired?: boolean;
};

const TOOL_WORDS: [string, string][] = [
  ["predict", "assessment"],
  ["documents", "document"],
  ["assistant", "research"],
  ["statutes", "statutes"],
];

function toolWords(tools: string[]): string {
  const words = TOOL_WORDS.filter(([key]) => tools.includes(key)).map(([, word]) => word);
  const text = words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : (words[0] ?? "");
  return text && text[0].toUpperCase() + text.slice(1);
}

function tabFor(tools: string[]): string {
  if (tools.length === 0 || tools.includes("predict") || tools.includes("documents")) return "assess";
  return tools.includes("assistant") ? "ask" : "law";
}

function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const minutes = Math.floor(Math.max(0, Date.now() - then) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return days === 1 ? "yesterday" : `${days} days ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function AccountPanel() {
  const { user, ready, enabled, signInWithEmail, signInWithGoogle, signOut } = useAuth();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!enabled) {
    return (
      <p className="text-[15px] leading-snug text-soft">
        Sign-in is switched off here, so matters aren’t saved between visits.
      </p>
    );
  }

  if (!ready) return null;

  if (user) {
    return (
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate text-[15px]">{user.email || "Signed in"}</span>
        <button type="button" onClick={() => signOut()} className="plain-link min-h-[44px] shrink-0 font-semibold">
          Sign out
        </button>
      </div>
    );
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await signInWithEmail(email);
      setSent(true);
    } catch (failure) {
      setError(plainly(failure, "The link couldn’t be sent. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <p className="text-[15px] leading-snug">
        A sign-in link is on its way to <b className="font-semibold">{email}</b>. Open it on this device.
      </p>
    );
  }

  return (
    <form onSubmit={send} className="grid gap-2">
      <label htmlFor="sidebar-email" className="font-semibold">
        Sign in to save your matters
      </label>
      <input
        id="sidebar-email"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="you@email.com"
        className="h-11 w-full bg-panel px-3 text-ink placeholder:text-soft"
      />
      <button type="submit" disabled={busy || !email.trim()} className="btn">
        {busy ? "Sending…" : "Email me a link"}
      </button>
      <button
        type="button"
        onClick={() => signInWithGoogle().catch((failure) => setError(plainly(failure, "Google sign-in didn’t open. Please try again.")))}
        className="btn-plain"
      >
        Continue with Google
      </button>
      {error && (
        <p role="alert" className="text-[15px] text-alert">
          {error}
        </p>
      )}
    </form>
  );
}

export function HistoryPanel({ onNavigate }: { onNavigate?: () => void }) {
  const { user, ready } = useAuth();
  const { sessionId, unsaved, unanswered, matterRenamed, matterDeleted } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const heading = useRef<HTMLHeadingElement>(null);
  const [items, setItems] = useState<SessionItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);

  const latest = useRef(0);
  const load = useCallback(() => {
    if (!user) {
      setItems(null);
      setFailed(false);
      return;
    }
    const req = ++latest.current;
    setLoading(true);
    getJson<{ sessions: SessionItem[] }>("/api/sessions")
      .then((d) => {
        if (req !== latest.current) return;
        const server = d.sessions || [];
        setFailed(false);
        setItems((cur) => {
          const now = Date.now();
          const drafts = (cur || [])
            .filter((x) => x.pending && !server.some((s) => s.session_id === x.session_id))
            .map((x) => ({ ...x, expired: now - Date.parse(x.updated_at) > DRAFT_TTL_MS }));
          return [...drafts, ...server];
        });
      })
      .catch((error) => {
        if (req !== latest.current) return;
        console.error(error);
        setFailed(true);
      })
      .finally(() => {
        if (req === latest.current) setLoading(false);
      });
  }, [user]);

  const stuck = (x: SessionItem) => x.expired || unsaved.includes(x.session_id) || unanswered.includes(x.session_id);
  const hasPending = !failed && !!items?.some((x) => x.pending && !stuck(x));
  useEffect(() => {
    if (!hasPending) return;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [hasPending, load]);

  useEffect(() => {
    load();
  }, [load, pathname]);
  useEffect(() => {
    const onFocus = () => load();
    const onStarted = (e: Event) => {
      const { sessionId: id, title } = (e as CustomEvent<{ sessionId: string; title: string }>).detail;
      setItems((cur) => {
        if (!cur) return cur;
        if (cur.some((x) => x.session_id === id)) {
          return cur.map((x) => (x.session_id === id && x.pending ? { ...x, title } : x));
        }
        const draft: SessionItem = {
          session_id: id,
          title,
          updated_at: new Date().toISOString(),
          tools: [],
          conversation_count: 0,
          pending: true,
        };
        return [draft, ...cur];
      });
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener(MATTER_STARTED, onStarted);
    window.addEventListener(MATTER_SAVED, onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener(MATTER_STARTED, onStarted);
      window.removeEventListener(MATTER_SAVED, onFocus);
    };
  }, [load]);

  if (!ready || !user) return null;

  async function rename(item: SessionItem, wanted: string) {
    const { title } = await postJson<{ title: string }>(`/api/sessions/${item.session_id}`, { title: wanted }, "PATCH");
    setItems((cur) => cur && cur.map((x) => (x.session_id === item.session_id ? { ...x, title } : x)));
    matterRenamed(item.session_id, item.title, title);
  }

  async function remove(item: SessionItem) {
    await deleteJson(`/api/sessions/${item.session_id}`);
    setItems((cur) => cur && cur.filter((x) => x.session_id !== item.session_id));
    if (new URLSearchParams(window.location.search).get("session") === item.session_id) {
      router.replace(window.location.pathname, { scroll: false });
    }
    matterDeleted(item.session_id);
    heading.current?.focus();
  }

  const shown = items?.filter((x) => !x.pending || !stuck(x) || x.session_id === sessionId || unsaved.includes(x.session_id));

  return (
    <div className="flex min-h-0 flex-1 flex-col pt-5">
      <h2 ref={heading} tabIndex={-1} className="px-6 font-sans text-[15px] tracking-normal text-soft">
        Your matters
      </h2>
      {failed && (
        <div role="status" className="mt-2 px-6 text-[15px] leading-snug">
          <p>
            {shown
              ? "This list couldn’t be refreshed, so it may be out of date."
              : "Your matters couldn’t be loaded. This doesn’t mean they are lost."}
          </p>
          <button type="button" onClick={load} disabled={loading} className="text-link min-h-[44px]">
            {loading ? "Trying…" : "Try again"}
          </button>
        </div>
      )}
      {!shown ? (
        !failed && (
          <p role="status" className="mt-2 px-6 text-[15px] text-soft">
            Loading…
          </p>
        )
      ) : shown.length === 0 ? (
        !failed && (
          <p className="mt-2 px-6 text-[15px] leading-snug text-soft">
            Nothing saved yet. Your first assessment or question will appear here.
          </p>
        )
      ) : (
        <ul className="matters">
          {shown.map((s) => {
            const open = s.session_id === sessionId;
            const waits = unsaved.includes(s.session_id);
            const about = s.pending
              ? stuck(s)
                ? "Not saved"
                : "Saving…"
              : [waits ? "Latest answer not saved" : toolWords(s.tools), timeAgo(s.updated_at)].filter(Boolean).join(", ");
            return (
              <MatterRow
                key={s.session_id}
                title={s.title || "Untitled matter"}
                about={about}
                open={open}
                href={s.pending ? undefined : `/workspace/${tabFor(s.tools)}?session=${s.session_id}`}
                onNavigate={onNavigate}
                onRename={(title) => rename(s, title)}
                onDelete={() => remove(s)}
              />
            );
          })}
        </ul>
      )}
    </div>
  );
}
