"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { BrandLoader } from "@/components/BrandLoader";
import { getJson } from "@/components/api";
import { useAuth } from "@/components/auth";


type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  payload: any | null;
  created_at: string;
};
type Thread = {
  conversation: { id: string; tool: string; title: string | null; created_at: string };
  messages: Message[];
};

const TOOL_HREF: Record<string, string> = {
  predict: "/predict",
  documents: "/predict",
  assistant: "/assistant",
  statutes: "/statutes",
};

export default function HistoryThread() {
  const { id } = useParams<{ id: string }>();
  const { user, ready } = useAuth();
  const [thread, setThread] = useState<Thread | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      setError("Sign in to view your saved history.");
      return;
    }
    getJson<Thread>(`/api/conversations/${id}`)
      .then(setThread)
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load this conversation."));
  }, [id, user, ready]);

  return (
    <WorkspaceShell>
      <main className="container-page max-w-3xl py-12">
        {error ? (
          <div className="card p-6 text-sm text-ink/70">{error}</div>
        ) : !thread ? (
          <div className="grid place-items-center py-24">
            <BrandLoader />
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="font-serif text-3xl font-light tracking-[-0.02em] text-ink sm:text-4xl">
                  {thread.conversation.title || "Conversation"}
                </h1>
                <p className="mt-1 text-xs text-ink/50">
                  {new Date(thread.conversation.created_at).toLocaleString()}
                </p>
              </div>
              <Link
                href={TOOL_HREF[thread.conversation.tool] || "/predict"}
                className="btn-primary px-4 py-2 text-sm"
              >
                Continue in tool
              </Link>
            </div>

            <div className="mt-8 space-y-4">
              {thread.messages.map((m) => (
                <ThreadMessage key={m.id} msg={m} />
              ))}
            </div>
          </>
        )}
      </main>
    </WorkspaceShell>
  );
}

function ThreadMessage({ msg }: { msg: Message }) {
  if (msg.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap rounded-xl bg-ink/[0.06] px-4 py-2.5 text-sm leading-relaxed text-ink">
          {msg.content}
        </div>
      </div>
    );
  }
  return (
    <div className="flex justify-start">
      <div className="max-w-[92%] space-y-3">
        <div className="whitespace-pre-wrap rounded-lg border border-ink/[0.07] bg-surface px-4 py-3 text-sm leading-relaxed text-ink/85">
          {msg.content || "No content"}
        </div>
        {msg.payload && <PredictionSummary payload={msg.payload} />}
      </div>
    </div>
  );
}

function PredictionSummary({ payload }: { payload: any }) {
  const outcome = payload.standing ? undefined : payload.likely_outcome;
  const LEAN_WORDS: Record<string, string> = {
    favourable: "Favourable",
    unfavourable: "Unfavourable",
    mixed: "Mixed",
    unclear: "Inconclusive",
  };
  const lean: string | undefined = payload.standing?.lean ? LEAN_WORDS[payload.standing.lean] : undefined;
  const sourcesOnly = !!payload.sources_only;
  const confidence = sourcesOnly ? undefined : payload.confidence;
  const CHECK_WORDS: Record<string, string> = {
    verified: "Verified",
    caution: "Partially verified",
    unverified: sourcesOnly ? "Unverified, sources only" : "Unverified",
  };
  const check: string | undefined = CHECK_WORDS[payload.verification_status as string];
  const cited = (
    payload.cited_cases?.length ? payload.cited_cases : payload.sources
  ) as Array<{ case_name?: string; citation?: string }> | undefined;
  const statutes = payload.statutes as Array<{ act?: string; section?: string }> | undefined;

  const hasStats = outcome || lean || confidence || check;
  if (!hasStats && !cited?.length && !statutes?.length) return null;

  return (
    <div className="rounded-lg border border-ink/[0.07] bg-surface px-4 py-3 text-sm">
      {hasStats && (
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-ink/75">
          {outcome && (
            <span><span className="text-ink/45">Outcome:</span> <span className="font-semibold">{outcome}</span></span>
          )}
          {lean && (
            <span><span className="text-ink/45">Outlook:</span> <span className="font-semibold">{lean}</span></span>
          )}
          {confidence && (
            <span><span className="text-ink/45">Confidence:</span> <span className="font-semibold capitalize">{confidence}</span></span>
          )}
          {check && (
            <span><span className="text-ink/45">Verification:</span> <span className="font-semibold">{check}</span></span>
          )}
        </div>
      )}
      {statutes?.length ? (
        <div className="mt-2 text-xs text-ink/60">
          <span className="text-xs font-medium text-ink/40">Statutes</span>
          <ul className="mt-1 space-y-0.5">
            {statutes.map((s, i) => (
              <li key={i}>{[s.act, s.section].filter(Boolean).join(", ")}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {cited?.length ? (
        <div className="mt-2 text-xs text-ink/60">
          <span className="text-xs font-medium text-ink/40">
            {sourcesOnly ? "Relevant judgments" : "Authorities cited"}
          </span>
          <ul className="mt-1 space-y-0.5">
            {cited.map((c, i) => (
              <li key={i}>{c.case_name}{c.citation ? `, ${c.citation}` : ""}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
