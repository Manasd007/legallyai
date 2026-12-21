"use client";

import { motion } from "framer-motion";
import { GlidePill } from "@/components/motion";
import { Suspense, useEffect, useState } from "react";
import { notFound, useParams, useRouter, useSearchParams } from "next/navigation";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { BrandLoader } from "@/components/BrandLoader";
import { ScalesIcon, ChatIcon, BookIcon } from "@/components/ui";
import { useSession, type Tool } from "@/components/session";
import { getJson } from "@/components/api";
import { AssessTab } from "@/components/tabs/AssessTab";
import { AskTab } from "@/components/tabs/AskTab";
import { LawTab } from "@/components/tabs/LawTab";
import type { StoredMessage } from "@/components/tabs/types";

type TabKey = "assess" | "ask" | "law";

const TABS: { key: TabKey; label: string; short: string; sub: string; icon: typeof ScalesIcon }[] = [
  { key: "assess", label: "Case Assessment", short: "Assess", sub: "Outlook, factors and documents", icon: ScalesIcon },
  { key: "ask", label: "Legal Research", short: "Research", sub: "Cited answers to questions of law", icon: ChatIcon },
  { key: "law", label: "Statute Finder", short: "Statutes", sub: "Governing Acts and sections", icon: BookIcon },
];

const TOOL_TO_TAB: Record<string, TabKey> = {
  predict: "assess",
  documents: "assess",
  assistant: "ask",
  statutes: "law",
};

type Hydrated = {
  sessionId: string;
  messages: Record<TabKey, StoredMessage[]>;
};

type SessionPayload = {
  session_id: string;
  title: string | null;
  conversations: {
    id: string;
    tool: string;
    title: string | null;
    messages: StoredMessage[];
  }[];
};

export default function WorkspaceTabPage() {
  return (
    <Suspense fallback={<ShellLoader />}>
      <Workspace />
    </Suspense>
  );
}

function ShellLoader() {
  return (
    <WorkspaceShell>
      <div className="grid min-h-[60vh] place-items-center">
        <BrandLoader />
      </div>
    </WorkspaceShell>
  );
}

function Workspace() {
  const router = useRouter();
  const params = useSearchParams();
  const routeTab = String(useParams().tab || "");
  const { sessionId, matter, ready, newSession, loadSession } = useSession();

  if (!TABS.some((t) => t.key === routeTab)) notFound();
  const [active, setActive] = useState<TabKey>(routeTab as TabKey);
  useEffect(() => {
    setActive(routeTab as TabKey);
  }, [routeTab]);
  const sessionParam = params.get("session");

  const [hydrated, setHydrated] = useState<Hydrated | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionParam || sessionParam === hydrated?.sessionId) return;
    if (sessionParam === sessionId && hydrated) return;

    let cancelled = false;
    setLoadError(null);
    getJson<SessionPayload>(`/api/sessions/${sessionParam}`)
      .then((data) => {
        if (cancelled) return;
        const messages: Record<TabKey, StoredMessage[]> = { assess: [], ask: [], law: [] };
        const conv: Partial<Record<Tool, string>> = {};
        for (const c of data.conversations) {
          const tab = TOOL_TO_TAB[c.tool];
          if (!tab) continue;
          messages[tab] = messages[tab].concat(c.messages || []);

          const toolKey: Tool = tab === "assess" ? "predict" : tab === "ask" ? "assistant" : "statutes";
          conv[toolKey] = c.id;
        }

        (Object.keys(messages) as TabKey[]).forEach((k) =>
          messages[k].sort((a, b) => (a.created_at < b.created_at ? -1 : 1)),
        );
        loadSession(data.session_id, conv, data.title || null);
        setHydrated({ sessionId: data.session_id, messages });
      })
      .catch((e) => !cancelled && setLoadError(e instanceof Error ? e.message : "This matter could not be loaded."));

    return () => {
      cancelled = true;
    };
  }, [sessionParam, sessionId, hydrated, loadSession]);

  function tabHref(key: TabKey) {
    return sessionParam ? `/workspace/${key}?session=${sessionParam}` : `/workspace/${key}`;
  }

  function setTab(key: TabKey) {
    if (key === active) return;
    setActive(key);
    window.history.replaceState(null, "", tabHref(key));
  }

  function startNew() {
    newSession();
    setHydrated(null);
    router.replace(`/workspace/${active}`, { scroll: false });
  }

  if (!ready) return <ShellLoader />;

  const awaitingSession = !!sessionParam && hydrated?.sessionId !== sessionParam;

  const initial = (tab: TabKey): StoredMessage[] | undefined =>
    hydrated && hydrated.sessionId === sessionId ? hydrated.messages[tab] : undefined;

  return (
    <WorkspaceShell>

      <main
        className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-4 py-6 sm:px-6 lg:px-8"
      >

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-4">
          <div
            role="tablist"
            aria-label="Workspace tools"
            className="-ml-2 flex max-w-full gap-0.5 overflow-x-auto [scrollbar-width:none]"
          >
          {TABS.map((t) => {
            const Icon = t.icon;
            const on = active === t.key;
            return (
              <motion.button
                key={t.key}
                role="tab"
                whileTap={{ scale: 0.96 }}
                aria-selected={on}
                aria-label={t.label}
                onClick={() => setTab(t.key)}
                className={`relative flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors duration-150 sm:px-3.5 ${
                  on ? "text-ink" : "text-ink/50 hover:text-ink/80"
                }`}
              >
                {on && <GlidePill id="ws-tab" className="rounded-full bg-ink/[0.07]" />}
                <Icon className={`relative h-4 w-4 max-[379px]:hidden ${on ? "text-gold-600" : "text-ink/35"}`} />
                <span className="relative sm:hidden">{t.short}</span>
                <span className="relative hidden sm:inline">{t.label}</span>
              </motion.button>
            );
          })}
          </div>
          <button onClick={startNew} className="btn-quiet shrink-0">
            <PlusIcon /> New matter
          </button>
        </div>

        {matter && (
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-xs font-medium text-ink/45">
              Matter
            </span>
            <h1 className="line-clamp-1 font-serif text-lg font-normal text-ink">
              {matter}
            </h1>
          </div>
        )}

        <div className="mt-6 flex min-h-0 flex-1 flex-col">
          {awaitingSession ? (
            loadError ? (
              <p className="py-10 text-center text-sm text-ink/60">{loadError}</p>
            ) : (
              <div className="grid flex-1 place-items-center">
                <BrandLoader label="Opening matter…" />
              </div>
            )
          ) : (
            <div key={sessionId} className="flex min-h-0 flex-1 flex-col">
              <div className={active === "assess" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
                <AssessTab initialMessages={initial("assess")} />
              </div>
              <div className={active === "ask" ? "mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col" : "hidden"}>
                <AskTab initialMessages={initial("ask")} />
              </div>
              <div className={active === "law" ? "mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col" : "hidden"}>
                <LawTab initialMessages={initial("law")} />
              </div>
            </div>
          )}
        </div>
      </main>
    </WorkspaceShell>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-3.5 w-3.5" aria-hidden>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
