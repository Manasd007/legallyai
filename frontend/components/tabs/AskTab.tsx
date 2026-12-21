"use client";

import { MaskReveal } from "@/components/motion";
import { AgentProgress, STAGES } from "@/components/Progress";
import { useEffect, useRef, useState } from "react";
import { Mic } from "lucide-react";
import { ScalesIcon } from "@/components/ui";
import { useSession } from "@/components/session";
import { CitedCase as CitedCaseCard, TrustBadge } from "@/components/CitedCase";
import { CheckChip, SourcesOnlyNotice, type CheckStatus } from "@/components/AnswerCheck";
import { postJson } from "@/components/api";
import { useVoiceSession, useVoiceEnabled, type CallResult } from "@/components/voice/useVoiceSession";
import { VoiceBar } from "@/components/voice/VoiceBar";
import { LiveTurns } from "@/components/voice/LiveTurns";
import { VoiceSummary } from "@/components/VoiceSummary";
import { TabIntro } from "@/components/tabs/TabIntro";
import type { StoredMessage } from "@/components/tabs/types";

type Cited = {
  case_name: string;
  citation: string;
  court: string;
  year: number | null;
  outcome: string;
  similarity: number;
  segment_role?: string;
  excerpt?: string;
  referenced?: boolean;
};
type Msg = {
  role: "user" | "assistant";
  content: string;
  cases?: Cited[];
  weak?: boolean;
  caution?: boolean;
  status?: CheckStatus;
  sourcesOnly?: boolean;

  voiceCitations?: string[];
};

const STARTERS = [
  "Can an employer dismiss an employee without an inquiry?",
  "When can a suit for specific performance of a sale agreement succeed?",
  "What are the grounds to challenge a tax reassessment notice?",
  "Is anticipatory bail available for economic offences?",
];

function hydrate(messages: StoredMessage[]): Msg[] {
  return messages.map((m) =>
    m.role === "user"
      ? { role: "user", content: m.content }
      : {
          role: "assistant",
          content: m.content,
          cases: m.payload?.cited_cases,
          weak: m.payload?.weak_retrieval,
          caution: m.payload?.grounding_caution,
          status: m.payload?.verification_status,
          sourcesOnly: m.payload?.sources_only,
          voiceCitations: m.payload?.voice_citations,
        },
  );
}

export function AskTab({ initialMessages }: { initialMessages?: StoredMessage[] }) {
  const { matter, setSituation, attach, commitConv } = useSession();
  const [messages, setMessages] = useState<Msg[]>(() =>
    initialMessages ? hydrate(initialMessages) : [],
  );
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const botAudioRef = useRef<HTMLAudioElement>(null);
  const voiceEnabled = useVoiceEnabled();
  const voice = useVoiceSession({ onComplete: (r) => absorbCall(r) });

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading]);

  async function ask(question: string) {
    if (!question.trim() || loading) return;

    if (messages.length === 0) setSituation(question);
    const history = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((m) => [...m, { role: "user", content: question }]);
    setInput("");
    setLoading(true);
    try {
      const data = await postJson<{
        answer: string;
        cited_cases?: Cited[];
        weak_retrieval?: boolean;
        grounding_caution?: boolean;
        verification_status?: CheckStatus;
        sources_only?: boolean;
        conversation_id?: string;
      }>("/api/chat", attach("assistant", { question, history }));
      commitConv("assistant", data.conversation_id);
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          content: data.answer,
          cases: data.cited_cases,
          weak: data.weak_retrieval,
          caution: data.grounding_caution,
          status: data.verification_status,
          sourcesOnly: data.sources_only,
        },
      ]);
    } catch (e) {
      setMessages((m) => [
        ...m,
        { role: "assistant", content: e instanceof Error ? e.message : "Request failed." },
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function absorbCall({ summary, citations, firstQuestion }: CallResult) {
    const question = firstQuestion || "Voice session";
    if (messages.length === 0) setSituation(question);
    setMessages((m) => [
      ...m,
      { role: "user", content: question },
      { role: "assistant", content: summary, voiceCitations: citations },
    ]);
    try {
      const data = await postJson<{ conversation_id?: string }>(
        "/api/voice/record",
        attach("assistant", { question, summary, citations, tool: "assistant" }),
      );
      commitConv("assistant", data.conversation_id);
    } catch {}
  }

  const voiceIdle = voice.phase === "idle";

  const composer = voiceIdle ? (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        ask(input);
      }}
      className="composer flex items-center gap-1 py-2 pl-2 pr-2"
    >
      <input
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder="Ask a question of Indian law…"
        className="flex-1 bg-transparent px-2.5 py-2 text-[15px] text-ink outline-none placeholder:text-ink/35"
      />
      {voiceEnabled && (
        <button
          type="button"
          onClick={() => voice.start(botAudioRef.current)}
          title="Use voice"
          aria-label="Start a voice conversation"
          className="grid h-9 w-9 place-items-center rounded-lg text-ink/45 transition hover:bg-ink/[0.05] hover:text-ink"
        >
          <Mic className="h-4 w-4" strokeWidth={1.8} aria-hidden />
        </button>
      )}
      <button
        type="submit"
        disabled={loading || !input.trim()}
        aria-label="Send"
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand text-onbrand transition duration-150 enabled:active:scale-90 enabled:hover:bg-brand/85 disabled:cursor-not-allowed disabled:bg-ink/10 disabled:text-ink/35"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden>
          <path d="M12 19V5M6 11l6-6 6 6" />
        </svg>
      </button>
    </form>
  ) : (
    <VoiceBar
      phase={voice.phase}
      status={voice.status}
      level={voice.level}
      agentSpeaking={voice.agentSpeaking}
      onStop={voice.stop}
      onCancel={voice.cancel}
    />
  );

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col">
      {messages.length === 0 && voiceIdle ? (
        <TabIntro
          title="Legal Research"
          subtitle="Ask any question of Indian law. Every answer cites the Supreme Court judgments it relies on, and follow-ups keep the context."
          composer={composer}
          matter={matter}
          onUseMatter={() => matter && ask(matter)}
          examples={STARTERS.map((q) => ({
            label: q,
            onClick: () => ask(q),
          }))}
        />
      ) : (
        <>

          <div className="flex-1 space-y-4 pb-4">
            {messages.map((m, i) => (
              <MessageBubble key={i} msg={m} />
            ))}
            {loading && <AgentProgress stages={STAGES.research} />}

            <LiveTurns turns={voice.turns} />
            <div ref={endRef} />
          </div>
          <div className="sticky bottom-4 pt-2">{composer}</div>
        </>
      )}

      <audio ref={botAudioRef} autoPlay />
    </div>
  );
}

function MessageBubble({ msg }: { msg: Msg }) {
  if (msg.role === "assistant" && msg.voiceCitations) {
    return <VoiceSummary content={msg.content} citations={msg.voiceCitations} />;
  }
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
    <MaskReveal className="flex justify-start">
      <div className="max-w-[92%] space-y-3">
        {msg.sourcesOnly ? (
          <SourcesOnlyNotice notice={msg.content} />
        ) : (
          <div className="whitespace-pre-wrap rounded-lg bg-surface/65 px-4 py-3 text-sm leading-relaxed text-ink/85">
            {(msg.weak || msg.caution || msg.status) && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {msg.weak && (
                  <span className="inline-flex rounded-full bg-gold-400/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-gold-700">
                    Limited precedent
                  </span>
                )}
                {msg.status ? (
                  <CheckChip status={msg.status} />
                ) : (
                  msg.caution && (
                    <span className="inline-flex rounded-full bg-gold-400/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-gold-700">
                      Review the cited authorities
                    </span>
                  )
                )}
              </div>
            )}
            {msg.content}
          </div>
        )}
        {msg.cases && msg.cases.length > 0 && (() => {
          const known = msg.cases.some((c) => c.referenced !== undefined);
          const cited = known ? msg.cases.filter((c) => c.referenced) : msg.cases;
          const relied = !msg.sourcesOnly && cited.length > 0;
          const ordered = known ? [...cited, ...msg.cases.filter((c) => !c.referenced)] : msg.cases;
          return (
          <div className="rounded-lg bg-surface/45 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-ink/55">
                <ScalesIcon className="h-4 w-4 text-gold-600" />{" "}
                {relied ? "Authorities cited" : "Relevant judgments"}
              </div>
              {relied && <TrustBadge verified={cited.length} fabricated={0} />}
            </div>
            <div className="mt-2.5 space-y-2">
              {ordered.map((c, i) => (
                <CitedCaseCard key={i} c={c} />
              ))}
            </div>
          </div>
          );
        })()}
      </div>
    </MaskReveal>
  );
}

