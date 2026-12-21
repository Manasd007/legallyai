"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth";
import { MATTER_SAVED, MATTER_STARTED, useSession } from "@/components/session";
import { AnimatePresence, motion } from "framer-motion";
import { EASE } from "@/components/motion";
import { getJson } from "@/components/api";
import { ScalesIcon, ChatIcon, BookIcon, DocIcon } from "@/components/ui";

const DRAFT_TTL_MS = 45_000;

type SessionItem = {
  session_id: string;
  title: string | null;
  updated_at: string;
  tools: string[];
  conversation_count: number;
  pending?: boolean;
};

const TOOL_META: Record<string, { icon: typeof ScalesIcon; label: string }> = {
  predict: { icon: ScalesIcon, label: "Case" },
  assistant: { icon: ChatIcon, label: "Question" },
  statutes: { icon: BookIcon, label: "Statutes" },
  documents: { icon: DocIcon, label: "Document" },
};

function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const s = Math.max(0, (Date.now() - then) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}

export function AccountPanel() {
  const { user, ready, enabled, signInWithEmail, signInWithGoogle, signOut } = useAuth();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!enabled) {
    return (
      <div className="px-1 text-[11px] leading-relaxed text-ink/50">
        Sign-in is unavailable in this environment, so matters are not saved between visits.
      </div>
    );
  }

  if (!ready) return <div className="skeleton h-12 rounded-xl" />;

  if (user) {
    return (
      <div className="rounded-xl bg-ink/[0.03] p-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink/10 text-xs font-semibold text-ink">
            {(user.email?.[0] || "U").toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-semibold text-ink/80">{user.email || "Signed in"}</span>
            <button onClick={signOut} className="text-[11px] font-medium text-ink/45 transition hover:text-ink/80">
              Sign out
            </button>
          </span>
        </div>
      </div>
    );
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || busy) return;
    setBusy(true);
    setErr(null);
    try {
      await signInWithEmail(email);
      setSent(true);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Couldn't send the link.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="rounded-xl bg-gold-400/[0.09] p-3 text-[11px] leading-relaxed text-ink/70">
        Check <span className="font-semibold">{email}</span> for a sign-in link. Open it on this device to continue.
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-ink/[0.03] p-3">
      <div className="text-xs font-medium text-ink/45">Save your matters</div>
      <form onSubmit={send} className="mt-2 flex flex-col gap-2">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@email.com"
          className="rounded-lg bg-surface px-2.5 py-1.5 text-xs text-ink shadow-[var(--elev-1)] outline-none placeholder:text-ink/40 focus:ring-2 focus:ring-gold-500/20"
        />
        <button type="submit" disabled={busy || !email.trim()} className="btn-primary justify-center px-3 py-1.5 text-xs">
          {busy ? "Sending…" : "Continue with email"}
        </button>
      </form>
      <button
        onClick={() => signInWithGoogle().catch((e) => setErr(e.message))}
        className="btn-ghost mt-2 w-full justify-center px-3 py-1.5 text-xs"
      >
        Continue with Google
      </button>
      {err && <p className="mt-1.5 text-[11px] text-red-600/80">{err}</p>}
    </div>
  );
}

export function HistoryPanel({ onNavigate }: { onNavigate?: () => void }) {
  const { user, ready } = useAuth();
  const { sessionId } = useSession();
  const pathname = usePathname();
  const [items, setItems] = useState<SessionItem[] | null>(null);

  const latest = useRef(0);
  const load = useCallback(() => {
    if (!user) {
      setItems(null);
      return;
    }
    const req = ++latest.current;
    getJson<{ sessions: SessionItem[] }>("/api/sessions")
      .then((d) => {
        if (req !== latest.current) return;
        const server = d.sessions || [];
        setItems((cur) => {
          const now = Date.now();
          const drafts = (cur || []).filter(
            (x) =>
              x.pending &&
              !server.some((s) => s.session_id === x.session_id) &&
              now - Date.parse(x.updated_at) < DRAFT_TTL_MS,
          );
          return [...drafts, ...server];
        });
      })
      .catch(() => {
        if (req === latest.current) setItems((cur) => cur ?? []);
      });
  }, [user]);

  const hasPending = !!items?.some((x) => x.pending);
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
        if (!cur || cur.some((x) => x.session_id === id)) return cur;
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

  const TOOL_ORDER = ["predict", "documents", "assistant", "statutes"];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-2 pb-1 text-xs font-medium text-ink/40">Recent matters</div>
      {items === null ? (
        <div className="space-y-1.5 px-1">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-9 rounded-lg" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="px-2 text-[11px] leading-relaxed text-ink/45">
          Your matters will appear here. Run an assessment or ask a question to begin.
        </p>
      ) : (
        <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto pr-1">
          <AnimatePresence initial={false}>
          {items.map((s) => {
            const active = s.session_id === sessionId;
            const tools = [...s.tools].sort((a, b) => TOOL_ORDER.indexOf(a) - TOOL_ORDER.indexOf(b));
            return (
              <motion.div
                key={s.session_id}
                layout="position"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                transition={{ duration: 0.3, ease: EASE }}
              >
              <Link
                href={`/workspace/assess?session=${s.session_id}`}
                onClick={onNavigate}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 transition ${
                  active ? "bg-ink/[0.07]" : "hover:bg-ink/[0.04]"
                }`}
              >
                <span className="flex shrink-0 -space-x-1.5">
                  {tools.map((t) => {
                    const Icon = (TOOL_META[t] || TOOL_META.assistant).icon;
                    return (
                      <span
                        key={t}
                        className="grid h-6 w-6 place-items-center rounded-full bg-surface text-ink/55 ring-2 ring-parchment"
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                    );
                  })}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-ink/80">
                    {s.title || "Session"}
                  </span>
                  <span className="block text-[11px] text-ink/45">
                    {s.pending ? <span className="shimmer-text">Saving…</span> : timeAgo(s.updated_at)}
                  </span>
                </span>
              </Link>
              </motion.div>
            );
          })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
