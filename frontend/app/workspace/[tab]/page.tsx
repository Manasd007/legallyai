"use client";

import { notFound, useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { getJson } from "@/components/api";
import { useAuth } from "@/components/auth";
import { MATTER_SAVED, newId, useSession, type SavedMatter, type Tool } from "@/components/session";
import { ShelfLoading } from "@/components/shelf/Loading";
import { AskTab } from "@/components/tabs/AskTab";
import { AssessTab } from "@/components/tabs/AssessTab";
import { LawTab } from "@/components/tabs/LawTab";
import type { StoredMessage } from "@/components/tabs/types";
import { WorkspaceLoading, WorkspaceShell } from "@/components/WorkspaceShell";
import { plainly } from "@/lib/errors";

const TABS = [
  { key: "assess", label: "Case assessment", short: "Assess", tool: "predict", View: AssessTab },
  { key: "ask", label: "Legal research", short: "Research", tool: "assistant", View: AskTab },
  { key: "law", label: "Statute finder", short: "Statutes", tool: "statutes", View: LawTab },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const TAB_OF_TOOL: Record<string, TabKey> = { predict: "assess", documents: "assess", assistant: "ask", statutes: "law" };

type Hydrated = { sessionId: string; messages: Record<TabKey, StoredMessage[]> };
type SavedSession = {
  session_id: string;
  title: string | null;
  conversations: { id: string; tool: string; messages: StoredMessage[] }[];
};

export default function WorkspaceTabPage() {
  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <Workspace />
    </Suspense>
  );
}

function sortByTab(saved: SavedSession) {
  const messages: Hydrated["messages"] = { assess: [], ask: [], law: [] };
  const conversations: Partial<Record<Tool, string>> = {};
  for (const conversation of saved.conversations) {
    const key = TAB_OF_TOOL[conversation.tool];
    const tab = TABS.find((t) => t.key === key);
    if (!tab) continue;
    messages[tab.key].push(...(conversation.messages ?? []));
    conversations[tab.tool] = conversation.id;
  }
  for (const list of Object.values(messages)) list.sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  return { messages, conversations };
}

function Workspace() {
  const router = useRouter();
  const params = useParams();
  const wanted = useSearchParams().get("session");
  const pathname = usePathname();
  const routeTab = TABS.find((tab) => tab.key === params.tab)?.key;
  if (!routeTab) notFound();
  const shownTab = TABS.find((tab) => pathname === `/workspace/${tab.key}`)?.key ?? routeTab;

  const { sessionId, matter, ready, enterScreen, newSession, loadSession } = useSession();
  const { user, enabled } = useAuth();
  const signedIn = ready && (!enabled || !!user);
  const [screen] = useState(newId);
  const [active, setActive] = useState<TabKey>(shownTab);
  const [hydrated, setHydrated] = useState<Hydrated | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const left = useRef<string | null>(null);
  const tabList = useRef<HTMLDivElement>(null);

  useEffect(() => setActive(shownTab), [shownTab]);

  useEffect(() => {
    enterScreen(screen);
    return () => enterScreen("");
  }, [enterScreen, screen]);

  useEffect(() => {
    const onSaved = (e: Event) => {
      const saved = (e as CustomEvent<SavedMatter[]>).detail;
      if (!saved.some((one) => one.sessionId === sessionId && one.screen === screen)) return;
      const { pathname: path, search } = window.location;
      if (!path.startsWith("/workspace/") || new URLSearchParams(search).has("session")) return;
      setHydrated({ sessionId, messages: { assess: [], ask: [], law: [] } });
      window.history.replaceState(null, "", `${path}?session=${sessionId}`);
    };
    window.addEventListener(MATTER_SAVED, onSaved);
    return () => window.removeEventListener(MATTER_SAVED, onSaved);
  }, [sessionId, screen]);

  useEffect(() => {
    if (!signedIn) return;
    if (wanted !== left.current) left.current = null;
    if (!wanted && hydrated && hydrated.sessionId !== sessionId) setHydrated(null);
    if (!wanted || wanted === hydrated?.sessionId || wanted === left.current) return;
    if (hydrated) {
      setHydrated(null);
      return;
    }
    let cancelled = false;
    setLoadError(null);
    getJson<SavedSession>(`/api/sessions/${wanted}`)
      .then((saved) => {
        if (cancelled) return;
        const { messages, conversations } = sortByTab(saved);
        loadSession(saved.session_id, conversations, saved.title || null);
        setHydrated({ sessionId: saved.session_id, messages });
        const filled = TABS.find((tab) => messages[tab.key].length > 0)?.key;
        if (filled && messages[shownTab].length === 0) {
          setActive(filled);
          window.history.replaceState(null, "", `/workspace/${filled}?session=${wanted}`);
        }
      })
      .catch((error) => {
        if (!cancelled) setLoadError(plainly(error, "This matter couldn’t be opened. Please try again."));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, wanted, hydrated, loadSession, attempt]);

  function show(key: TabKey) {
    if (key === active) return;
    setActive(key);
    window.scrollTo(0, 0);
    window.history.replaceState(null, "", `/workspace/${key}${wanted ? `?session=${wanted}` : ""}`);
  }

  function moveTab(e: KeyboardEvent) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (TABS.findIndex((tab) => tab.key === active) + step + TABS.length) % TABS.length;
    show(TABS[next].key);
    tabList.current?.querySelectorAll("button")[next].focus();
  }

  function startNew() {
    left.current = wanted;
    newSession();
    setHydrated(null);
    router.replace(`/workspace/${active}`, { scroll: false });
  }

  if (!ready) return <WorkspaceLoading />;

  const opening = !!wanted && hydrated?.sessionId !== wanted;

  return (
    <WorkspaceShell>
      <main className="flex min-h-[calc(100svh-60px)] flex-col lg:min-h-svh">
        <div className="flex items-center justify-between gap-x-3 px-[max(18px,3.2vw)] lg:pt-3">
          <div ref={tabList} role="tablist" aria-label="Tools" onKeyDown={moveTab} className="tools">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                id={`tab-${tab.key}`}
                aria-controls={`panel-${tab.key}`}
                aria-selected={active === tab.key}
                tabIndex={active === tab.key ? 0 : -1}
                onClick={() => show(tab.key)}
              >
                <span className="sm:hidden">{tab.short}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            ))}
          </div>
          <button type="button" onClick={startNew} className="plain-link min-h-[44px] shrink-0 text-soft hover:text-ink max-sm:text-[15px]">
            New matter
          </button>
        </div>
        <h1 className={matter ? "mt-2 line-clamp-1 px-[max(18px,3.2vw)] !font-print !text-[17px] text-soft lg:sr-only" : "sr-only"}>{matter ?? "Workspace"}</h1>

        <div className="flex min-h-0 flex-1 flex-col">
          {opening ? (
            <div className="grid flex-1 place-items-center">
              {loadError ? (
                <div className="grid max-w-[30rem] justify-items-center gap-4 px-[18px] text-center">
                  <p role="alert">{loadError}</p>
                  <button type="button" onClick={() => setAttempt((n) => n + 1)} className="btn">
                    Try again
                  </button>
                </div>
              ) : (
                <ShelfLoading label="Getting your matter" />
              )}
            </div>
          ) : (
            <div key={sessionId} className="flex min-h-0 flex-1 flex-col">
              {TABS.map(({ key, View }) => (
                <div
                  key={key}
                  role="tabpanel"
                  id={`panel-${key}`}
                  aria-labelledby={`tab-${key}`}
                  className={active === key ? "flex min-h-0 flex-1 flex-col" : "hidden"}
                >
                  <View initialMessages={hydrated?.sessionId === sessionId ? hydrated.messages[key] : undefined} />
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </WorkspaceShell>
  );
}
