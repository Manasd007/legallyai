"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { postJson } from "@/components/api";
import { useAuth } from "@/components/auth";
import { plainly } from "@/lib/errors";
import { requestStart } from "@/lib/startRequest";

export const MATTER_STARTED = "legally:matter-started";
export const MATTER_SAVED = "legally:matter-saved";




const KEY = "legally.session.v2";
const OLD_KEY = "legally.session.v1";

export type Tool = "predict" | "assistant" | "statutes";

export type Saved = { conversation_id?: string | null; saved?: boolean; save_id?: string };

export type SavedMatter = { sessionId: string; screen: string };

type Unsaved = SavedMatter & { run: () => Promise<Saved> };

const saveById = (id: string) => () => postJson<Saved>("/api/save", { save_id: id });

type Persisted = {
  owner: string | null;
  sessionId: string;
  matter: string | null;
  conv: Partial<Record<Tool, string>>;
};

type Ctx = {
  sessionId: string;
  matter: string | null;
  ready: boolean;
  setSituation: (text: string, replace?: boolean) => void;
  clearSituation: () => void;
  convId: (tool: Tool) => string | null;
  commitConv: (tool: Tool, reply: Saved) => void;
  keepUnsaved: (run: Unsaved["run"]) => void;
  matterFailed: () => void;
  unsaved: string[];
  unanswered: string[];
  lost: boolean;
  dismissLost: () => void;
  saveAgain: () => Promise<string | null>;
  resetConv: (tool: Tool) => void;
  attach: <T extends object>(
    tool: Tool,
    body: T,
  ) => T & { conversation_id: string | null; session_id: string };
  screen: string;
  enterScreen: (screen: string) => void;
  matterRenamed: (sessionId: string, from: string | null, to: string) => void;
  matterDeleted: (sessionId: string) => void;
  newSession: () => void;
  startAssessment: (facts: string) => void;
  loadSession: (sessionId: string, conv: Partial<Record<Tool, string>>, matter: string | null) => void;
};

const SessionContext = createContext<Ctx | null>(null);

export function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }
}

function blank(owner: string | null): Persisted {
  return { owner, sessionId: newId(), matter: null, conv: {} };
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const { user, ready: authReady } = useAuth();
  const userId = user?.id ?? null;
  const [state, setState] = useState<Persisted>({ owner: null, sessionId: "", matter: null, conv: {} });
  const [restored, setRestored] = useState(false);
  const [waiting, setWaiting] = useState<Unsaved[]>([]);
  const [lost, setLost] = useState(false);
  const [unanswered, setUnanswered] = useState<string[]>([]);
  const [screen, enterScreen] = useState("");
  const current = useRef(userId);
  current.current = userId;
  const ready = restored && authReady && state.owner === userId;

  useEffect(() => {
    let next: Persisted | null = null;
    try {
      localStorage.removeItem(OLD_KEY);
      const raw = localStorage.getItem(KEY);
      if (raw) next = JSON.parse(raw) as Persisted;
    } catch {
    }
    setState(next?.sessionId ? next : blank(null));
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored || !authReady) return;
    setState((s) => {
      if (s.owner === userId) return s;
      return s.owner === null ? { ...s, owner: userId } : blank(userId);
    });
  }, [restored, authReady, userId]);

  useEffect(() => {
    setWaiting([]);
    setUnanswered([]);
    setLost(false);
  }, [userId]);

  useEffect(() => {
    if (!state.sessionId) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
    }
  }, [state]);

  const announced = useRef<string | null>(null);
  useEffect(() => {
    const title = `${state.sessionId} ${state.matter}`;
    if (!ready || !state.matter || announced.current === title) return;
    announced.current = title;
    window.dispatchEvent(
      new CustomEvent(MATTER_STARTED, { detail: { sessionId: state.sessionId, title: state.matter } }),
    );
  }, [ready, state.matter, state.sessionId]);

  const setSituation = useCallback((text: string, replace = false) => {
    const situation = text.trim();
    if (!situation) return;
    setState((s) => (s.matter && !replace ? s : { ...s, matter: situation }));
  }, []);

  const clearSituation = useCallback(() => setState((s) => ({ ...s, matter: null })), []);

  const convId = useCallback(
    (tool: Tool) => state.conv[tool] ?? null,
    [state.conv],
  );

  const keepUnsaved = useCallback(
    (run: Unsaved["run"]) => {
      if (userId && current.current === userId) setWaiting((was) => [...was, { sessionId: state.sessionId, screen, run }]);
    },
    [userId, state.sessionId, screen],
  );

  const matterFailed = useCallback(() => setUnanswered((was) => [...was, state.sessionId]), [state.sessionId]);

  const saveAgain = useCallback(async () => {
    const left: Unsaved[] = [];
    const saved: SavedMatter[] = [];
    let problem: string | null = null;
    let gone = false;
    for (const item of waiting) {
      try {
        const reply = await item.run();
        if (reply.saved !== false) saved.push({ sessionId: item.sessionId, screen: item.screen });
        else if (reply.save_id) left.push({ ...item, run: saveById(reply.save_id) });
        else gone = true;
      } catch (error) {
        problem = plainly(error);
        left.push(item);
      }
    }
    setWaiting((now) => [...left, ...now.filter((item) => !waiting.includes(item))]);
    if (gone) setLost(true);
    window.dispatchEvent(new CustomEvent<SavedMatter[]>(MATTER_SAVED, { detail: saved }));
    return left.length ? (problem ?? "It still couldn’t be saved. Please try again in a minute.") : null;
  }, [waiting]);

  const commitConv = useCallback(
    (tool: Tool, reply: Saved) => {
      const id = reply.conversation_id;
      if (reply.saved === false && reply.save_id) keepUnsaved(saveById(reply.save_id));
      if (!id) return;
      if (reply.saved !== false) {
        setUnanswered((was) => was.filter((one) => one !== state.sessionId));
        window.dispatchEvent(
          new CustomEvent<SavedMatter[]>(MATTER_SAVED, { detail: [{ sessionId: state.sessionId, screen }] }),
        );
      }
      setState((s) =>
        s.sessionId !== state.sessionId || s.conv[tool] === id ? s : { ...s, conv: { ...s.conv, [tool]: id } },
      );
    },
    [state.sessionId, screen, keepUnsaved],
  );

  const resetConv = useCallback((tool: Tool) => {
    setState((s) => {
      if (!(tool in s.conv)) return s;
      const conv = { ...s.conv };
      delete conv[tool];
      return { ...s, conv };
    });
  }, []);

  const attach = useCallback(
    <T extends object>(tool: Tool, body: T) => ({
      ...body,
      conversation_id: state.conv[tool] ?? null,
      session_id: state.sessionId,
    }),
    [state.conv, state.sessionId],
  );

  const newSession = useCallback(() => {
    setState((s) => blank(s.owner));
  }, []);

  const startAssessment = useCallback(
    (facts: string) => {
      const next = { ...blank(state.owner), matter: facts.trim() };
      requestStart(next.sessionId);
      setState(next);
    },
    [state.owner],
  );

  const matterRenamed = useCallback((sessionId: string, from: string | null, to: string) => {
    setState((s) => (s.sessionId === sessionId && s.matter === from ? { ...s, matter: to } : s));
    window.dispatchEvent(new CustomEvent<SavedMatter[]>(MATTER_SAVED, { detail: [] }));
  }, []);

  const matterDeleted = useCallback((sessionId: string) => {
    setWaiting((was) => was.filter((item) => item.sessionId !== sessionId));
    setUnanswered((was) => was.filter((one) => one !== sessionId));
    setState((s) => (s.sessionId === sessionId ? blank(s.owner) : s));
    window.dispatchEvent(new CustomEvent<SavedMatter[]>(MATTER_SAVED, { detail: [] }));
  }, []);

  const loadSession = useCallback(
    (sessionId: string, conv: Partial<Record<Tool, string>>, matter: string | null) => {
      setState((s) => ({ ...s, sessionId, conv, matter }));
    },
    [],
  );

  return (
    <SessionContext.Provider
      value={{
        sessionId: state.sessionId,
        matter: ready ? state.matter : null,
        ready,
        setSituation,
        clearSituation,
        convId,
        commitConv,
        keepUnsaved,
        matterFailed,
        unsaved: waiting.map((item) => item.sessionId),
        unanswered,
        lost,
        dismissLost: () => setLost(false),
        saveAgain,
        resetConv,
        attach,
        screen,
        enterScreen,
        matterRenamed,
        matterDeleted,
        newSession,
        startAssessment,
        loadSession,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used within <SessionProvider>");
  return ctx;
}
