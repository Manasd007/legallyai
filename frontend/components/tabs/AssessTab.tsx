"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Mic } from "lucide-react";
import { ScalesIcon, DocIcon } from "@/components/ui";
import { useSession } from "@/components/session";
import { useVoiceSession, useVoiceEnabled, type CallResult } from "@/components/voice/useVoiceSession";
import { VoiceBar } from "@/components/voice/VoiceBar";
import { LiveTurns } from "@/components/voice/LiveTurns";
import { VoiceSummary } from "@/components/VoiceSummary";
import { FadeUp, GlidePill, MaskReveal } from "@/components/motion";
import { motion } from "framer-motion";
import { CopyButton } from "@/components/CopyButton";
import { CitedCase as CitedCaseCard, TrustBadge } from "@/components/CitedCase";
import { CheckChip, FlaggedList, SourcesOnlyNotice, type CheckStatus } from "@/components/AnswerCheck";
import { postJson, readJsonResponse, authHeaders } from "@/components/api";
import { DocAnalysisView, type Analysis } from "@/components/DocAnalysis";
import { TabIntro } from "@/components/tabs/TabIntro";
import { AgentProgress, ResultSkeleton, STAGES } from "@/components/Progress";
import type { StoredMessage } from "@/components/tabs/types";

type Source = {
  court?: string;
  year?: number | null;
  outcome?: string;
  segment_role?: string;
  excerpt?: string;
  similarity?: number;
};
type CitedCase = { case_name: string; citation: string; relevance: string; source?: Source };
type Verification = {
  verified_count: number;
  fabricated_count: number;
  max_similarity: number;
  weak_retrieval: boolean;
};
type Factor = { factor: string; assessment: "favorable" | "unfavorable" | "unclear"; reason: string };
type PrecedentCase = {
  case_name: string;
  citation: string;
  outcome: string;
  label: number;
  similarity: number;
};
type Signals = {
  precedent_vote?: {
    applicable: boolean;
    win_probability: number | null;
    n_cases: number;
    won: number;
    lost: number;
    cases?: PrecedentCase[];
  };
  llm_forecast?: { likely_outcome: string; label: number | null };
  classifier?: { available: boolean; win_probability: number | null };
  agreement?: string;
  confidence?: string;
  signals_used?: string[];
  note?: string | null;
};
type PartyRole = "filer" | "respondent" | "unknown";
type Lean = "favourable" | "mixed" | "unfavourable" | "unclear";
type Side = "favour" | "against" | "mixed";
type StandingCase = {
  case_name: string;
  citation: string;
  year?: number | null;
  outcome: string;
  bucket: string;
  for_user: Side;
  relevance: number | null;
};
type Standing = {
  lean: Lean;
  party_role: PartyRole;
  assumed_role: boolean;
  legacy?: boolean;
  counts: { favour: number; against: number; mixed: number; analogues: number; pool_cases?: number };
  cases: StandingCase[];
  abstain_reasons: { code: string; text: string }[];
  signals?: {
    past_cases: "favour" | "against" | "split" | null;
    trained_model: "favour" | "against" | null;
    analysis: "favour" | "against" | null;
  };
  base_rate?: { n_cases: number; filer_won_share: number } | null;
};
type QueryResponse = {
  category: string;
  situation_summary?: string;
  likely_outcome?: string;
  confidence?: string;
  standing?: Standing;
  prediction_signals?: Signals;
  reasoning?: string;
  key_factors?: Factor[];
  what_would_strengthen?: string[];
  cited_cases?: CitedCase[];
  verification?: Verification;
  answer?: string;
  message?: string;
  out_of_scope?: boolean;
  web_sources?: { title: string; snippet: string; url: string }[];
  disclaimer?: string;
  verification_status?: CheckStatus;
  sources_only?: boolean;
  sources?: ChatCited[];
  notice?: string;
  validation?: { flagged?: string[] };
};

const EXAMPLES = [
  "My employer terminated me without notice or any inquiry after 12 years of service. Can I challenge the dismissal?",
  "The trial court rejected my suit for specific performance of an agreement to sell land. Should I appeal?",
  "A tax authority issued a reassessment notice four years after the original assessment. Is it valid?",
];

type ChatCited = {
  case_name: string;
  citation: string;
  court?: string;
  year?: number | null;
  outcome?: string;
  similarity: number;
  segment_role?: string;
  excerpt?: string;
};

type Item =
  | { id: number; role: "user"; text: string; fileName?: string; control?: boolean }
  | { id: number; role: "assistant"; kind: "prediction"; data: QueryResponse }
  | { id: number; role: "assistant"; kind: "doc"; analysis: Analysis }
  | {
      id: number;
      role: "assistant";
      kind: "text";
      content: string;
      cases?: ChatCited[];
      weak?: boolean;
      status?: CheckStatus;
      sourcesOnly?: boolean;
    }

  | { id: number; role: "assistant"; kind: "voice"; content: string; citations: string[] }
  | { id: number; role: "assistant"; kind: "error"; content: string };

const ACCEPT = ".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp,.bmp,.tiff,.gif";
const MAX_BYTES = 10 * 1024 * 1024;

function isDocPayload(p: any): boolean {
  return !!p && typeof p.doc_id === "string" && (p.summary !== undefined || p.suggested_questions !== undefined);
}

function hydrate(
  messages: StoredMessage[],
  nextId: () => number,
): { items: Item[]; docId: string | null; predicted: boolean; role: PartyRole } {
  const items: Item[] = [];
  let docId: string | null = null;
  let predicted = false;
  let role: PartyRole = "unknown";
  for (const m of messages) {
    if (m.role === "user") {
      items.push({ id: nextId(), role: "user", text: m.content });
      continue;
    }
    const p = m.payload;
    if (p && typeof p.category === "string") {
      items.push({ id: nextId(), role: "assistant", kind: "prediction", data: p as QueryResponse });
      predicted = true;
      const saved = (p as QueryResponse).standing;
      if (saved && !saved.assumed_role) role = saved.party_role;
    } else if (isDocPayload(p)) {
      items.push({ id: nextId(), role: "assistant", kind: "doc", analysis: p as Analysis });
      docId = p.doc_id;
    } else if (p?.source === "voice") {
      items.push({
        id: nextId(),
        role: "assistant",
        kind: "voice",
        content: m.content,
        citations: p.voice_citations || [],
      });
    } else {
      items.push({
        id: nextId(),
        role: "assistant",
        kind: "text",
        content: m.content,
        cases: p?.cited_cases,
        weak: p?.weak_retrieval,
        status: p?.verification_status,
        sourcesOnly: p?.sources_only,
      });
    }
  }
  return { items, docId, predicted, role };
}

export function AssessTab({ initialMessages }: { initialMessages?: StoredMessage[] }) {
  const { matter, sessionId, setSituation, attach, commitConv, resetConv } = useSession();

  const idRef = useRef(0);
  const nextId = () => ++idRef.current;

  const seed = useRef(
    initialMessages
      ? hydrate(initialMessages, nextId)
      : { items: [] as Item[], docId: null, predicted: false, role: "unknown" as PartyRole },
  ).current;

  const [items, setItems] = useState<Item[]>(seed.items);
  const [input, setInput] = useState("");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadKind, setLoadKind] = useState<keyof typeof STAGES>("assess");
  const [docId, setDocId] = useState<string | null>(seed.docId);
  const [predicted, setPredicted] = useState(seed.predicted);
  const [partyRole, setPartyRole] = useState<PartyRole>(seed.role);

  const seededMatter = useRef(seed.items.length > 0);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const botAudioRef = useRef<HTMLAudioElement>(null);
  const voice = useVoiceSession({ onComplete: (r) => absorbCall(r) });

  const push = (it: Item) => setItems((cur) => [...cur, it]);

  useEffect(() => {
    if (matter && input.trim() === "" && items.length === 0) setInput(matter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matter]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [items, loading]);

  function pickFile(f: File | undefined) {
    if (!f) return;
    if (f.size > MAX_BYTES) {
      push({
        id: nextId(),
        role: "assistant",
        kind: "error",
        content: "That file is over 10 MB. Please attach a smaller document.",
      });
      return;
    }
    setPendingFile(f);
  }

  async function analyzeFile(file: File): Promise<Analysis> {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("session_id", sessionId);

    const r = await fetch("/api/doc/analyze", {
      method: "POST",
      headers: { ...(await authHeaders()) },
      body: fd,
    });
    const analysis = await readJsonResponse<Analysis>(r);
    commitConv("predict", (analysis as { conversation_id?: string }).conversation_id);
    return analysis;
  }

  const FULL_ASSESSMENT_RE =
    /\b(?:full|complete|detailed|proper|whole)\s+(?:case\s+)?(?:assessment|analysis|report|evaluation|breakdown)\b|\b(?:run|give|do|show)\s+(?:me\s+)?(?:the|a|an)?\s*(?:full\s+)?assessment\b|\bassess\s+(?:my|the|this)\s+(?:case|matter|situation)\b/i;

  function assessmentContext(): string {
    const parts: string[] = [];
    if (matter) parts.push(matter.trim());
    for (const it of items) {
      if (it.role === "user") {
        if (it.control) continue;
        const t = it.text.trim();

        if (t && !FULL_ASSESSMENT_RE.test(t)) parts.push(t);
      } else if (it.kind === "voice") {
        parts.push(it.content.trim());
      }
    }

    return Array.from(new Set(parts.filter(Boolean))).join("\n\n");
  }

  function textHistory() {
    return items
      .filter((it) => it.role === "user" || (it.role === "assistant" && it.kind === "text"))
      .map((it) =>
        it.role === "user"
          ? { role: "user", content: it.text }
          : { role: "assistant", content: (it as Extract<Item, { kind: "text" }>).content },
      );
  }

  async function runFullAssessment(roleOverride?: PartyRole) {
    if (loading) return;
    const role = roleOverride ?? partyRole;
    const question = assessmentContext();
    if (!question) {
      push({
        id: nextId(),
        role: "assistant",
        kind: "error",
        content: "Describe the facts of the matter first, then the full assessment can run.",
      });
      return;
    }
    setLoadKind("assess");
    setLoading(true);
    try {
      const data = await postJson<QueryResponse & { conversation_id?: string }>(
        "/api/query",
        attach("predict", { question, party_role: role }),
      );
      commitConv("predict", data.conversation_id);
      push({ id: nextId(), role: "assistant", kind: "prediction", data });
      setPredicted(true);
    } catch (e) {
      push({
        id: nextId(),
        role: "assistant",
        kind: "error",
        content: e instanceof Error ? e.message : "Request failed. Please try again.",
      });
    } finally {
      setLoading(false);
    }
  }

  async function send() {
    const text = input.trim();
    const file = pendingFile;
    if ((!text && !file) || loading) return;

    const firstUserTurn = !items.some((it) => it.role === "user");
    push({ id: nextId(), role: "user", text, fileName: file?.name });
    if (text && firstUserTurn && !seededMatter.current) {
      setSituation(text);
      seededMatter.current = true;
    }
    setInput("");
    setPendingFile(null);

    if (text && !file && !firstUserTurn && FULL_ASSESSMENT_RE.test(text)) {
      await runFullAssessment();
      return;
    }

    setLoadKind(file ? "document" : "assess");
    setLoading(true);
    try {
      if (file) {
        const analysis = await analyzeFile(file);
        setDocId(analysis.doc_id);
        push({ id: nextId(), role: "assistant", kind: "doc", analysis });
        if (text) {
          const d = await postJson<{ answer: string; conversation_id?: string }>(
            "/api/doc/chat",
            attach("predict", { doc_id: analysis.doc_id, question: text }),
          );
          commitConv("predict", d.conversation_id);
          push({ id: nextId(), role: "assistant", kind: "text", content: d.answer });
        }
      } else if (docId) {
        const d = await postJson<{ answer: string; conversation_id?: string }>(
          "/api/doc/chat",
          attach("predict", { doc_id: docId, question: text }),
        );
        commitConv("predict", d.conversation_id);
        push({ id: nextId(), role: "assistant", kind: "text", content: d.answer });
      } else if (!predicted) {
        const data = await postJson<QueryResponse & { conversation_id?: string }>(
          "/api/query",
          attach("predict", { question: text, party_role: partyRole }),
        );
        commitConv("predict", data.conversation_id);
        push({ id: nextId(), role: "assistant", kind: "prediction", data });
        setPredicted(true);
      } else {
        const d = await postJson<{
          answer: string;
          cited_cases?: ChatCited[];
          weak_retrieval?: boolean;
          verification_status?: CheckStatus;
          sources_only?: boolean;
          conversation_id?: string;
        }>("/api/chat", attach("predict", { question: text, history: textHistory() }));
        commitConv("predict", d.conversation_id);
        push({
          id: nextId(),
          role: "assistant",
          kind: "text",
          content: d.answer,
          cases: d.cited_cases,
          weak: d.weak_retrieval,
          status: d.verification_status,
          sourcesOnly: d.sources_only,
        });
      }
    } catch (e) {
      push({
        id: nextId(),
        role: "assistant",
        kind: "error",
        content: e instanceof Error ? e.message : "Request failed. Please try again.",
      });
    } finally {
      setLoading(false);
    }
  }

  async function assessDoc(analysis: Analysis) {
    if (loading) return;
    const situation = (analysis.your_position || analysis.summary || analysis.title || "").trim();
    if (!situation) {
      push({
        id: nextId(),
        role: "assistant",
        kind: "error",
        content: "The facts could not be extracted from this document. Try one of the suggested questions instead.",
      });
      return;
    }
    push({ id: nextId(), role: "user", text: "Assess this document" });
    if (!seededMatter.current) {
      setSituation(situation);
      seededMatter.current = true;
    }
    setLoadKind("assess");
    setLoading(true);
    try {
      const data = await postJson<QueryResponse & { conversation_id?: string }>(
        "/api/query",
        attach("predict", { question: situation, party_role: partyRole }),
      );
      commitConv("predict", data.conversation_id);
      push({ id: nextId(), role: "assistant", kind: "prediction", data });
      setPredicted(true);
    } catch (e) {
      push({
        id: nextId(),
        role: "assistant",
        kind: "error",
        content: e instanceof Error ? e.message : "Request failed.",
      });
    } finally {
      setLoading(false);
    }
  }

  async function absorbCall({ summary, citations, firstQuestion }: CallResult) {
    const question = firstQuestion || "Voice session";
    push({ id: nextId(), role: "user", text: question });
    push({ id: nextId(), role: "assistant", kind: "voice", content: summary, citations });
    if (!seededMatter.current) {
      setSituation(question);
      seededMatter.current = true;
    }
    try {
      const d = await postJson<{ conversation_id?: string }>(
        "/api/voice/record",
        attach("predict", { question, summary, citations, tool: "predict" }),
      );
      commitConv("predict", d.conversation_id);
    } catch {}
  }

  async function askDoc(useDocId: string, question: string) {
    if (loading || !question.trim()) return;
    push({ id: nextId(), role: "user", text: question });
    setLoadKind("research");
    setLoading(true);
    try {
      const d = await postJson<{ answer: string; conversation_id?: string }>(
        "/api/doc/chat",
        attach("predict", { doc_id: useDocId, question }),
      );
      commitConv("predict", d.conversation_id);
      push({ id: nextId(), role: "assistant", kind: "text", content: d.answer });
    } catch (e) {
      push({
        id: nextId(),
        role: "assistant",
        kind: "error",
        content: e instanceof Error ? e.message : "Request failed.",
      });
    } finally {
      setLoading(false);
    }
  }

  function rerunAs(role: PartyRole) {
    if (loading) return;
    setPartyRole(role);
    push({
      id: nextId(),
      role: "user",
      control: true,
      text: role === "respondent" ? "Re-assess as respondent" : "Re-assess as petitioner",
    });
    void runFullAssessment(role);
  }

  function retryAssessment() {
    if (loading) return;
    push({ id: nextId(), role: "user", control: true, text: "Retry verification" });
    void runFullAssessment();
  }

  function startOver() {
    setItems([]);
    setDocId(null);
    setPredicted(false);
    setInput("");
    setPendingFile(null);
    seededMatter.current = false;
    resetConv("predict");
  }

  const voiceIdle = voice.phase === "idle";
  const empty = items.length === 0;

  const offerAssessmentOn = (() => {
    for (let i = items.length - 1; i >= 0; i -= 1) {
      const it = items[i];
      if (it.role !== "assistant") continue;
      if (it.kind === "prediction") return null;
      if (it.kind === "voice") return it.id;
    }
    return null;
  })();
  const latestDoc = [...items]
    .reverse()
    .find((it): it is Extract<Item, { kind: "doc" }> => it.role === "assistant" && it.kind === "doc");

  const composer = voiceIdle ? (
    <Composer
      input={input}
      setInput={setInput}
      pendingFile={pendingFile}
      onPick={pickFile}
      onClearFile={() => setPendingFile(null)}
      onSend={send}
      onVoice={() => voice.start(botAudioRef.current)}
      loading={loading}
      fileRef={fileRef}
      partyRole={partyRole}
      setPartyRole={setPartyRole}
    />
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

  const zeroState = empty && voiceIdle;

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col">
      {zeroState ? (
        <TabIntro
          title="Case Assessment"
          subtitle="Describe the facts of a matter, or upload a notice, order or contract. Legally AI benchmarks it against comparable Supreme Court judgments."
          composer={composer}
          matter={matter}
          onUseMatter={() => matter && setInput(matter)}
          examples={EXAMPLES.map((ex) => ({
            label: ex,
            onClick: () => setInput(ex),
          }))}
        />
      ) : (
        <>
          <div className="mx-auto flex w-full max-w-3xl justify-end">
            <button onClick={startOver} className="btn-quiet shrink-0 text-xs">
              Start over
            </button>
          </div>

          <div className="mt-2 flex-1 space-y-6 pb-6">
            {items.map((it) => {
              const wide = it.role === "assistant" && (it.kind === "prediction" || it.kind === "doc");
              return (
                <div key={it.id} className={wide ? "w-full" : "mx-auto w-full max-w-3xl"}>
                  <Row
                    item={it}
                    onFullAssessment={
                      it.id === offerAssessmentOn && !loading ? () => void runFullAssessment() : undefined
                    }
                    onRerunAs={!loading ? rerunAs : undefined}
                    onRetry={!loading ? retryAssessment : undefined}
                  />
                </div>
              );
            })}
            {!loading && latestDoc && (
              <div className="mx-auto w-full max-w-3xl">
                <DocFollowUp analysis={latestDoc.analysis} onAssess={assessDoc} onAsk={askDoc} />
              </div>
            )}
            {loading && (
              <div className="mx-auto w-full max-w-3xl">
                <AgentProgress key={loadKind + items.length} stages={STAGES[loadKind]} />
                {loadKind !== "research" && <ResultSkeleton />}
              </div>
            )}

            <div className="mx-auto w-full max-w-3xl">
              <LiveTurns turns={voice.turns} />
            </div>
            <div ref={endRef} />
          </div>
          <div className="pointer-events-none sticky bottom-0 z-10 -mx-4 bg-gradient-to-t from-parchment via-parchment/95 to-transparent px-4 pb-4 pt-6 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
            <div className="pointer-events-auto mx-auto w-full max-w-3xl">{composer}</div>
          </div>
        </>
      )}

      <audio ref={botAudioRef} autoPlay />
    </div>
  );
}

function Row({
  item,
  onFullAssessment,
  onRerunAs,
  onRetry,
}: {
  item: Item;
  onFullAssessment?: () => void;
  onRerunAs?: (role: PartyRole) => void;
  onRetry?: () => void;
}) {
  if (item.role === "user") return <UserBubble text={item.text} fileName={item.fileName} />;
  if (item.kind === "prediction")
    return (
      <FadeUp>
        <Result res={item.data} onRerunAs={onRerunAs} onRetry={onRetry} />
      </FadeUp>
    );
  if (item.kind === "doc")
    return (
      <FadeUp>
        <DocAnalysisView analysis={item.analysis} />
      </FadeUp>
    );
  if (item.kind === "voice")
    return (
      <FadeUp>
        <VoiceSummary
          content={item.content}
          citations={item.citations}
          onFullAssessment={onFullAssessment}
        />
      </FadeUp>
    );
  if (item.kind === "error")
    return (
      <div className="rounded-lg border-2 border-red-400 bg-red-500/[0.06] px-4 py-3 text-sm text-red-600 dark:text-red-400 dark:text-red-300">
        {item.content}
      </div>
    );
  return (
    <AssistantText
      content={item.content}
      cases={item.cases}
      weak={item.weak}
      status={item.status}
      sourcesOnly={item.sourcesOnly}
    />
  );
}

function UserBubble({ text, fileName }: { text: string; fileName?: string }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] space-y-2">
        {fileName && (
          <div className="ml-auto flex w-fit items-center gap-2 rounded-lg bg-surface/70 px-3 py-2 text-xs text-ink/70">
            <DocIcon className="h-4 w-4 text-gold-600" />
            <span className="max-w-[200px] truncate">{fileName}</span>
          </div>
        )}
        {text && (
          <div className="whitespace-pre-wrap rounded-xl bg-ink/[0.06] px-4 py-2.5 text-sm leading-relaxed text-ink">
            {text}
          </div>
        )}
      </div>
    </div>
  );
}

function AssistantText({
  content,
  cases,
  weak,
  status,
  sourcesOnly,
}: {
  content: string;
  cases?: ChatCited[];
  weak?: boolean;
  status?: CheckStatus;
  sourcesOnly?: boolean;
}) {
  return (
    <div className="flex justify-start">
      <div className="max-w-[92%] space-y-3">
        {sourcesOnly ? (
          <SourcesOnlyNotice notice={content} />
        ) : (
          <div className="whitespace-pre-wrap rounded-lg bg-surface/65 px-4 py-3 text-sm leading-relaxed text-ink/85">
            {(weak || status) && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {weak && (
                  <span className="inline-flex rounded-full bg-gold-400/15 px-2 py-0.5 font-mono text-[11px] font-medium text-gold-700">
                    Limited precedent
                  </span>
                )}
                <CheckChip status={status} />
              </div>
            )}
            {content}
          </div>
        )}
        {cases && cases.length > 0 && (
          <div className="rounded-lg bg-surface/45 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-ink/55">
                <ScalesIcon className="h-4 w-4 text-gold-600" />{" "}
                {sourcesOnly ? "Relevant judgments" : "Authorities cited"}
              </div>
              {!sourcesOnly && <TrustBadge verified={cases.length} fabricated={0} />}
            </div>
            <div className="mt-2.5 space-y-2">
              {cases.map((c, i) => (
                <CitedCaseCard key={i} c={c} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function DocFollowUp({
  analysis,
  onAssess,
  onAsk,
}: {
  analysis: Analysis;
  onAssess: (a: Analysis) => void;
  onAsk: (docId: string, q: string) => void;
}) {
  const questions = analysis.suggested_questions.slice(0, 4);
  if (questions.length === 0 && !analysis.your_position && !analysis.summary) return null;

  return (
    <div className="panel border-gold-500/25 bg-gold-400/[0.05]">
      <div className="text-xs font-medium text-gold-700">
        Continue with this document
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onAssess(analysis)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-brand px-3.5 py-1.5 text-xs font-medium text-onbrand transition hover:shadow-brutal active:translate-x-0 active:translate-y-0 active:shadow-none"
        >
          <ScalesIcon className="h-3.5 w-3.5 text-gold-400" /> Run a case assessment
        </button>
        {questions.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => onAsk(analysis.doc_id, q)}
            className="cursor-pointer rounded-lg bg-surface px-3.5 py-1.5 text-left text-xs font-medium text-ink/80 transition hover:bg-gold-400/10 hover:text-ink"
          >
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}

function Composer({
  input,
  setInput,
  pendingFile,
  onPick,
  onClearFile,
  onSend,
  onVoice,
  loading,
  fileRef,
  partyRole,
  setPartyRole,
}: {
  input: string;
  setInput: (v: string) => void;
  pendingFile: File | null;
  onPick: (f: File | undefined) => void;
  onClearFile: () => void;
  onSend: () => void;
  onVoice: () => void;
  loading: boolean;
  fileRef: React.RefObject<HTMLInputElement | null>;
  partyRole: PartyRole;
  setPartyRole: (r: PartyRole) => void;
}) {
  const canSend = !loading && (input.trim().length > 0 || !!pendingFile);
  const voiceEnabled = useVoiceEnabled();
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [input]);

  return (
    <div className="composer">
      {pendingFile && (
        <div className="mx-3 mt-3 flex items-center gap-2 rounded-lg bg-gold-400/[0.1] px-3 py-2 text-xs text-ink/80">
          <DocIcon className="h-4 w-4 shrink-0 text-gold-600" />
          <span className="min-w-0 flex-1 truncate">{pendingFile.name}</span>
          <button
            onClick={onClearFile}
            aria-label="Remove file"
            className="grid h-5 w-5 shrink-0 place-items-center rounded-md text-ink/40 transition hover:bg-ink/10 hover:text-ink"
          >
            ✕
          </button>
        </div>
      )}

      <textarea
        ref={taRef}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            onSend();
          }
        }}
        rows={1}
        placeholder="Describe the facts of your matter, or upload a document…"
        className="block min-h-[52px] w-full resize-none bg-transparent px-4 pb-1 pt-4 text-[15px] leading-relaxed text-ink outline-none placeholder:text-ink/35 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      />

      <div className="flex items-center gap-1 px-2 pb-2">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          aria-label="Attach a document"
          title="Attach a document"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-ink/45 transition hover:bg-ink/[0.05] hover:text-ink"
        >
          <PaperclipIcon />
        </button>
        <input
          ref={fileRef}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            onPick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <RoleMenu value={partyRole} onChange={setPartyRole} />
        <span className="flex-1" />
        {voiceEnabled && (
          <button
            type="button"
            onClick={onVoice}
            aria-label="Start a voice conversation"
            title="Use voice"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-ink/45 transition hover:bg-ink/[0.05] hover:text-ink"
          >
            <Mic className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden />
          </button>
        )}
        <button
          onClick={onSend}
          disabled={!canSend}
          aria-label="Send"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand text-onbrand transition duration-150 enabled:active:scale-90 enabled:hover:bg-brand/85 disabled:cursor-not-allowed disabled:bg-ink/10 disabled:text-ink/35"
        >
          <ArrowUpIcon />
        </button>
      </div>
    </div>
  );
}

function ArrowUpIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden>
      <path d="M12 19V5M6 11l6-6 6 6" />
    </svg>
  );
}

function PaperclipIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden
    >
      <path d="M21.44 11.05l-9.19 9.19a5 5 0 0 1-7.07-7.07l9.19-9.19a3 3 0 0 1 4.24 4.24l-9.2 9.19a1 1 0 0 1-1.41-1.41l8.49-8.49" />
    </svg>
  );
}

function Result({
  res,
  onRerunAs,
  onRetry,
}: {
  res: QueryResponse;
  onRerunAs?: (role: PartyRole) => void;
  onRetry?: () => void;
}) {
  if (res.category === "not_legal") {
    if (res.out_of_scope && res.answer) return <OutOfScope res={res} />;
    return <Notice>{res.message}</Notice>;
  }
  if (res.category === "general_legal") {
    return (
      <section className="panel">
        <div className="panel-label">Answer</div>
        <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed text-ink/85">{res.answer}</p>
      </section>
    );
  }

  const ps = res.prediction_signals;
  const st = standingOf(res);

  if (res.sources_only)
    return <SourcesOnlyResult res={res} st={st} onRetry={onRetry} onRerunAs={res.standing ? onRerunAs : undefined} />;

  const copyText = [
    `Outlook: ${(LEAN_META[st.lean] ?? LEAN_META.unclear).headline}`,
    countsSentence(st),
    st.lean === "unclear" && st.abstain_reasons.length
      ? `Why the outlook is inconclusive: ${st.abstain_reasons.map((r) => r.text).join(" ")}`
      : "",
    "Based on how comparable judgments were decided. This is not a prediction of your outcome.",
    res.situation_summary ? `\nFacts: ${res.situation_summary}` : "",
    res.reasoning ? `\nAnalysis:\n${res.reasoning}` : "",
    res.cited_cases && res.cited_cases.length
      ? `\nAuthorities cited:\n${res.cited_cases.map((c) => `- ${c.case_name} ${c.citation}`).join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const hasFactors = !!res.key_factors && res.key_factors.length > 0;
  const hasSteps = !!res.what_would_strengthen && res.what_would_strengthen.length > 0;
  const hasPrecedent = st.cases.length > 0;
  const hasCited = !!res.cited_cases && res.cited_cases.length > 0;

  const cards: { key: string; node: React.ReactNode }[] = [
    hasFactors && { key: "factors", node: <StrongWeakPoints factors={res.key_factors!} /> },
    hasPrecedent && { key: "precedent", node: <AnalogueList st={st} /> },
    hasSteps && { key: "steps", node: <NextSteps steps={res.what_would_strengthen!} /> },
    hasCited && {
      key: "cited",
      node: <CitedPanel cases={res.cited_cases!} verification={res.verification} />,
    },
  ].filter(Boolean) as { key: string; node: React.ReactNode }[];
  const anySupporting = cards.length > 0;

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between">
        <span className="panel-label flex items-center gap-2">
          <ScalesIcon className="h-3.5 w-3.5 text-gold-600" /> Case Assessment
        </span>
        <CopyButton text={copyText} label="Copy report" />
      </div>

      <MaskReveal delay={0}>
        <StandingCard st={st} onRerunAs={res.standing ? onRerunAs : undefined} />
      </MaskReveal>

      {res.reasoning && (
        <MaskReveal delay={0.16} className="panel">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="panel-label">Analysis</div>
            <CheckChip status={res.verification_status} />
          </div>
          <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed text-ink/85">{res.reasoning}</p>
          {res.verification_status === "caution" && <FlaggedList flagged={res.validation?.flagged} />}
        </MaskReveal>
      )}

      {anySupporting && (
        <MaskReveal delay={0.3}>
          {cards.length > 1 ? (
            <BalancedColumns items={cards} />
          ) : (
            <div className="space-y-5">{cards.map((c) => <div key={c.key}>{c.node}</div>)}</div>
          )}
        </MaskReveal>
      )}

      {ps && (
        <MaskReveal delay={0.42}>
          <MethodDisclosure st={st} ps={ps} />
        </MaskReveal>
      )}
    </section>
  );
}

function SourcesOnlyResult({
  res,
  st,
  onRetry,
  onRerunAs,
}: {
  res: QueryResponse;
  st: Standing;
  onRetry?: () => void;
  onRerunAs?: (role: PartyRole) => void;
}) {
  const sources = res.sources ?? [];
  const notice =
    res.notice ?? "We couldn't check the written analysis against the judgments, so we're not showing it.";
  const copyText = [
    `Outlook: ${(LEAN_META[st.lean] ?? LEAN_META.unclear).headline}`,
    countsSentence(st),
    notice,
    sources.length
      ? `\nRelevant judgments:\n${sources.map((c) => `- ${c.case_name} ${c.citation}`).join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between">
        <span className="panel-label flex items-center gap-2">
          <ScalesIcon className="h-3.5 w-3.5 text-gold-600" /> Case Assessment
        </span>
        <CopyButton text={copyText} label="Copy report" />
      </div>

      <MaskReveal delay={0}>
        <SourcesOnlyNotice notice={notice} onRetry={onRetry} />
      </MaskReveal>

      <MaskReveal delay={0.16}>
        <StandingCard st={st} onRerunAs={onRerunAs} />
      </MaskReveal>

      {sources.length > 0 && (
        <MaskReveal delay={0.3} className="panel">
          <h2 className="flex items-center gap-2 font-serif text-base font-semibold text-ink">
            <ScalesIcon className="h-4 w-4 text-gold-600" /> Relevant judgments
          </h2>
          <p className="mt-1 text-xs text-ink/55">
            The passages the analysis would have relied on. Preview a passage verbatim, or open a case to read the
            full judgment.
          </p>
          <div className="mt-3 space-y-2.5">
            {sources.map((c, i) => (
              <CitedCaseCard key={i} c={c} />
            ))}
          </div>
        </MaskReveal>
      )}
    </section>
  );
}

function BalancedColumns({ items }: { items: { key: string; node: React.ReactNode }[] }) {
  const refs = useRef<Record<string, HTMLDivElement | null>>({});
  const [split, setSplit] = useState<number[] | null>(null);
  useLayoutEffect(() => {
    if (split) return;
    const h = items.map((it) => (refs.current[it.key]?.offsetHeight ?? 0) + 20);
    let best = items.map((_, i) => i % 2);
    let bestDiff = Infinity;
    for (let mask = 0; mask < 1 << items.length; mask += 2) {
      const sums = [0, 0];
      h.forEach((v, i) => (sums[(mask >> i) & 1] += v));
      const diff = Math.abs(sums[0] - sums[1]);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = items.map((_, i) => (mask >> i) & 1);
      }
    }
    setSplit(best);
  }, [split, items]);
  const cols: React.ReactNode[][] = [[], []];
  items.forEach((it, i) =>
    cols[split ? split[i] : i % 2].push(
      <div key={it.key} ref={(el) => void (refs.current[it.key] = el)}>
        {it.node}
      </div>,
    ),
  );
  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-5">{cols[0]}</div>
      <div className="flex min-w-0 flex-col gap-5">{cols[1]}</div>
    </div>
  );
}

const CITED_PREVIEW = 3;

function CitedPanel({ cases, verification }: { cases: CitedCase[]; verification?: Verification }) {
  const [all, setAll] = useState(false);
  const shown = all ? cases : cases.slice(0, CITED_PREVIEW);
  const hidden = cases.length - shown.length;
  return (
    <div className="panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-serif text-base font-semibold text-ink">
          <ScalesIcon className="h-4 w-4 text-gold-600" /> Authorities cited
        </h2>
        {verification && (
          <TrustBadge verified={verification.verified_count} fabricated={verification.fabricated_count} />
        )}
      </div>
      <p className="mt-1 text-xs text-ink/55">
        Each authority is an indexed Supreme Court judgment. Select one to read it in full.
      </p>
      <div className="mt-3 space-y-2.5">
        {shown.map((c, i) => (
          <CitedCaseCard key={i} c={c} />
        ))}
      </div>
      {(hidden > 0 || all) && cases.length > CITED_PREVIEW && (
        <button onClick={() => setAll((v) => !v)} className="btn-quiet mt-2 text-xs">
          {all ? "Show fewer" : `Show all ${cases.length} authorities`}
        </button>
      )}
    </div>
  );
}

type LeanMeta = { word: string; headline: string; tone: "good" | "neutral" | "bad" };

const LEAN_META: Record<Lean, LeanMeta> = {
  favourable: { word: "Favourable", headline: "Precedent favours your position.", tone: "good" },
  unfavourable: { word: "Unfavourable", headline: "Precedent is against your position.", tone: "bad" },
  mixed: { word: "Mixed", headline: "Precedent is divided.", tone: "neutral" },
  unclear: { word: "Inconclusive", headline: "There is not enough precedent to form an outlook.", tone: "neutral" },
};

const TONE: Record<LeanMeta["tone"], { chip: string }> = {
  good: { chip: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/60" },
  neutral: { chip: "bg-gold-400/15 text-gold-700 border-gold-500/60" },
  bad: { chip: "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/60" },
};

const SIDE_META: Record<Side, { label: string; pill: string; bar: string }> = {
  favour: {
    label: "Favourable",
    pill: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    bar: "bg-emerald-500/80",
  },
  against: {
    label: "Adverse",
    pill: "border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400",
    bar: "bg-red-500/75",
  },
  mixed: {
    label: "Mixed or procedural",
    pill: "border-gold-500/50 bg-gold-400/15 text-gold-700",
    bar: "bg-gold-500/70",
  },
};

const ROLE_WORDS: Record<PartyRole, string> = {
  filer: "the petitioner or appellant",
  respondent: "the respondent",
  unknown: "the petitioner or appellant",
};

function legacyStanding(res: QueryResponse): Standing {
  const ps = res.prediction_signals;
  const pv = ps?.precedent_vote;
  const cases: StandingCase[] = (pv?.cases ?? []).map((c) => ({
    case_name: c.case_name,
    citation: c.citation,
    outcome: c.outcome,
    bucket: c.label === 1 ? "allowed" : "dismissed",
    for_user: c.label === 1 ? "favour" : "against",
    relevance: null,
  }));
  const dir = (p: number | null | undefined) =>
    typeof p === "number" && Math.abs(p - 0.5) >= 0.1 ? (p >= 0.5 ? "favour" : "against") : null;
  return {
    lean: "unclear",
    party_role: "unknown",
    assumed_role: true,
    legacy: true,
    counts: {
      favour: pv?.won ?? 0,
      against: pv?.lost ?? 0,
      mixed: 0,
      analogues: (pv?.won ?? 0) + (pv?.lost ?? 0) || cases.length,
    },
    cases,
    abstain_reasons: [
      {
        code: "legacy",
        text: "This assessment was saved by an earlier version that showed a percentage. Run it again for the current outlook.",
      },
    ],
    signals: {
      past_cases: pv?.n_cases ? (pv.won > pv.lost ? "favour" : pv.won < pv.lost ? "against" : "split") : null,
      trained_model: ps?.classifier?.available ? dir(ps.classifier.win_probability) : null,
      analysis: ps?.llm_forecast?.label === 1 ? "favour" : ps?.llm_forecast?.label === 0 ? "against" : null,
    },
    base_rate: null,
  };
}

function standingOf(res: QueryResponse): Standing {
  return res.standing ?? legacyStanding(res);
}

function countsSentence(st: Standing): string {
  const { favour, against, mixed, analogues } = st.counts;
  if (!analogues) return "No comparable Supreme Court judgments were found in the library.";
  if (analogues === 1) {
    const how = favour ? "was decided in your favour" : against ? "was decided against your side" : "ended in a mixed or procedural outcome";
    return `Only one comparable Supreme Court judgment was found, and it ${how}.`;
  }
  const parts = [`${favour} favourable`, `${against} adverse`];
  if (mixed) parts.push(`${mixed} mixed or procedural`);
  const last = parts.pop();
  return `${analogues} comparable Supreme Court judgments: ${parts.join(", ")}${parts.length ? " and " : ""}${last}.`;
}

function baseRateSentence(st: Standing): string | null {
  const br = st.base_rate;
  if (!br || typeof br.filer_won_share !== "number") return null;
  const filerTenths = Math.round(br.filer_won_share * 10);
  const respondent = st.party_role === "respondent";
  const tenths = respondent ? 10 - filerTenths : filerTenths;
  const who = respondent ? "the respondent" : "the petitioner or appellant";
  return `Baseline: across all ${br.n_cases.toLocaleString("en-IN")} judgments in the library, ${who} succeeded in about ${tenths} in 10 decided matters.`;
}

function StandingCard({ st, onRerunAs }: { st: Standing; onRerunAs?: (role: PartyRole) => void }) {
  const meta = LEAN_META[st.lean] ?? LEAN_META.unclear;
  const tone = TONE[meta.tone];
  const { favour, against, mixed, analogues } = st.counts;
  const base = baseRateSentence(st);

  return (
    <div className="panel-hero overflow-hidden">
      <div className="panel-label">Outlook</div>

      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <h2 className="max-w-2xl font-serif text-2xl font-semibold leading-snug text-ink sm:text-[2rem]">{meta.headline}</h2>
        <span className={`shrink-0 rounded-full border px-3 py-1 font-mono text-[11px] font-medium ${tone.chip}`}>
          {meta.word}
        </span>
      </div>

      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink/75">{countsSentence(st)}</p>

      {analogues > 0 && (
        <div className="mt-4">
          <div
            className="flex h-3 overflow-hidden rounded-full bg-ink/10"
            role="img"
            aria-label={`${favour} favourable, ${against} adverse, ${mixed} mixed or procedural`}
          >
            {(["favour", "mixed", "against"] as Side[]).map((k) =>
              st.counts[k] ? (
                <div key={k} className={SIDE_META[k].bar} style={{ width: `${(st.counts[k] / analogues) * 100}%` }} />
              ) : null,
            )}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ink/55">
            <span><span className="font-semibold text-emerald-700 dark:text-emerald-300">{favour}</span> favourable</span>
            {mixed > 0 && <span><span className="font-semibold text-gold-700">{mixed}</span> mixed or procedural</span>}
            <span><span className="font-semibold text-red-600 dark:text-red-400">{against}</span> adverse</span>
          </div>
        </div>
      )}

      {st.lean === "unclear" && st.abstain_reasons.length > 0 && (
        <div className="mt-4 rounded-[10px] border border-gold-500/40 bg-gold-400/[0.07] p-3.5 text-xs leading-relaxed text-ink/75">
          <span className="font-semibold text-ink/85">Why the outlook is inconclusive</span>
          <ul className="mt-1.5 list-disc space-y-1 pl-4">
            {st.abstain_reasons.map((r) => (
              <li key={r.code}>{r.text}</li>
            ))}
          </ul>
        </div>
      )}

      {!st.legacy && (
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-ink/60">
          <span>
            Assessed for {ROLE_WORDS[st.party_role]}
            {st.assumed_role ? " (no side was specified)" : ""}.
          </span>
          {onRerunAs && (
            <button
              type="button"
              onClick={() => onRerunAs(st.party_role === "respondent" ? "filer" : "respondent")}
              className="rounded-full bg-ink/[0.05] px-3 py-1 font-medium text-ink/75 transition hover:bg-ink/[0.09] hover:text-ink"
            >
              {st.party_role === "respondent" ? "Re-assess as petitioner" : "Re-assess as respondent"}
            </button>
          )}
        </div>
      )}

      <div className="mt-4 rounded-[10px] bg-ink/[0.03] p-3.5 text-xs leading-relaxed text-ink/65">
        The outlook reflects how comparable judgments were decided. It is not a prediction of your outcome and has not
        been validated on lay descriptions of facts.
        {base && <span className="mt-1 block text-ink/55">{base}</span>}
      </div>
    </div>
  );
}

const ASSESSMENT_META: Record<Factor["assessment"], { tag: string; chip: string; iconWrap: string }> = {
  favorable: {
    tag: "Strength",
        chip: "bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300",
    iconWrap: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  },
  unfavorable: {
    tag: "Risk",
        chip: "bg-red-500/10 text-red-600 dark:text-red-400 ring-red-500/25 dark:text-red-300",
    iconWrap: "bg-red-500/10 text-red-600 dark:text-red-400",
  },
  unclear: {
    tag: "Fact-dependent",
        chip: "bg-ink/5 text-ink/60 ring-ink/15",
    iconWrap: "bg-ink/5 text-ink/45",
  },
};

function FactorIcon({ kind }: { kind: Factor["assessment"] }) {
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: "h-4 w-4",
    "aria-hidden": true,
  };
  if (kind === "favorable")
    return (
      <svg {...common}>
        <path d="M3 17l6-6 4 4 8-8" />
        <path d="M17 7h4v4" />
      </svg>
    );
  if (kind === "unfavorable")
    return (
      <svg {...common}>
        <path d="M3 7l6 6 4-4 8 8" />
        <path d="M17 17h4v-4" />
      </svg>
    );
  return (
    <svg {...common}>
      <path d="M5 12h14" />
    </svg>
  );
}

function StrongWeakPoints({ factors }: { factors: Factor[] }) {
  const tally = {
    favorable: factors.filter((f) => f.assessment === "favorable").length,
    unfavorable: factors.filter((f) => f.assessment === "unfavorable").length,
    unclear: factors.filter((f) => f.assessment === "unclear").length,
  };

  return (
    <div className="panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-serif text-base font-semibold text-ink">Key factors</h2>
          <p className="mt-1 text-xs text-ink/55">
            The issues comparable judgments turned on, weighed against the facts of this matter.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 text-[11px] font-medium">
          <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
            {tally.favorable} {tally.favorable === 1 ? "strength" : "strengths"}
          </span>
          <span className="rounded-full border border-red-500/40 bg-red-500/10 px-2 py-0.5 text-red-600 dark:text-red-400 dark:text-red-300">
            {tally.unfavorable} {tally.unfavorable === 1 ? "risk" : "risks"}
          </span>
          <span className="rounded-full bg-ink/5 px-2 py-0.5 text-ink/55">{tally.unclear} fact-dependent</span>
        </div>
      </div>

      <ul className="mt-4 divide-y divide-ink/[0.07]">
        {factors.map((f, i) => {
          const m = ASSESSMENT_META[f.assessment] ?? ASSESSMENT_META.unclear;
          return (
            <li
              key={i}
              className="flex items-start gap-3 py-3"
            >
              <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg ${m.iconWrap}`}>
                <FactorIcon kind={f.assessment} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-sm font-semibold text-ink">{f.factor}</span>
                  <span
                    className={`whitespace-nowrap rounded-full px-2 py-0.5 font-mono text-[11px] font-medium ring-1 ring-inset ${m.chip}`}
                  >
                    {m.tag}
                  </span>
                </div>
                {f.reason && <p className="mt-1 text-xs leading-relaxed text-ink/65">{f.reason}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function NextSteps({ steps }: { steps: string[] }) {
  return (
    <div className="panel border-gold-500/25 bg-gold-400/[0.05]">
      <h2 className="font-serif text-base font-semibold text-ink">Recommended next steps</h2>
      <p className="mt-1 text-xs text-ink/60">
        Steps that strengthened comparable matters. Review them with an advocate.
      </p>
      <ul className="mt-4 space-y-2.5 text-sm text-ink/80">
        {steps.map((step, i) => (
          <li key={i} className="flex gap-3">
            <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-gold-500/20 text-[11px] font-semibold text-gold-700">
              {i + 1}
            </span>
            <span className="leading-relaxed">{step}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AnalogueList({ st }: { st: Standing }) {
  const { favour, against, mixed } = st.counts;
  return (
    <div className="panel">
      <h2 className="font-serif text-base font-semibold text-ink">
        Comparable judgments{" "}
        <span className="text-sm font-normal text-ink/50">
          ({favour} favourable, {against} adverse{mixed ? `, ${mixed} mixed or procedural` : ""})
        </span>
      </h2>
      <p className="mt-1 text-xs text-ink/55">
        How the Supreme Court decided the matters closest to yours, from your side of the case.
      </p>
      <ul className="mt-3 space-y-2.5">
        {st.cases.map((c, i) => {
          const m = SIDE_META[c.for_user] ?? SIDE_META.mixed;
          return (
            <li
              key={i}
              className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 transition hover:bg-ink/[0.04]"
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-ink">{c.case_name}</div>
                <div className="truncate text-xs text-ink/50">
                  {[c.citation || "Supreme Court of India", c.year].filter(Boolean).join(", ")}
                  {c.outcome && <span className="text-ink/40">. {c.outcome}</span>}
                </div>
              </div>
              <span
                className={`shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium ${m.pill}`}
              >
                {m.label}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function dirWord(d: string | null | undefined): string {
  if (d === "favour") return "Favourable";
  if (d === "against") return "Adverse";
  if (d === "split") return "Divided";
  return "Inconclusive";
}

function MethodDisclosure({ st, ps }: { st: Standing; ps?: Signals }) {
  const sig = st.signals;
  const { favour, against, mixed } = st.counts;
  const rows = [
    {
      key: "Precedent",
      value: dirWord(sig?.past_cases),
      sub: st.counts.analogues
        ? `${favour} favourable, ${against} adverse${mixed ? `, ${mixed} mixed or procedural` : ""}`
        : "no comparable judgments",
    },
    {
      key: "Outcome model",
      value: ps?.classifier?.available === false ? "Unavailable" : dirWord(sig?.trained_model),
      sub: "trained on past judgments; uncalibrated, so only its direction is used",
    },
    {
      key: "AI analysis",
      value: dirWord(sig?.analysis),
      sub: sig?.analysis ? "reasoned from the retrieved judgments" : "reached no firm view on these judgments",
    },
  ];

  return (
    <details className="panel group">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
        <span className="font-serif text-base font-semibold text-ink">Methodology</span>
        <span className="text-xs text-ink/50 transition group-open:hidden">Show details</span>
        <span className="hidden text-xs text-ink/50 group-open:inline">Hide</span>
      </summary>
      <p className="mt-3 text-sm leading-relaxed text-ink/70">
        Three independent signals are combined. Where they disagree, or comparable judgments are too few, the outlook
        is marked &ldquo;Inconclusive&rdquo;. No percentage is shown, because none of these signals is calibrated to
        produce a reliable one.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {rows.map((r) => (
          <div key={r.key} className="rounded-[10px] bg-ink/[0.02] p-3">
            <div className="text-xs font-medium text-ink/50">{r.key}</div>
            <div className="mt-1.5 font-serif text-xl font-semibold text-ink">{r.value}</div>
            <div className="mt-1 text-[11px] leading-snug text-ink/55">{r.sub}</div>
          </div>
        ))}
      </div>
    </details>
  );
}

const ROLE_OPTIONS: { value: PartyRole; label: string; hint: string }[] = [
  { value: "filer", label: "Petitioner / Appellant", hint: "You are filing, suing, appealing or seeking relief" },
  { value: "respondent", label: "Respondent", hint: "The other side brought the case or appeal against you" },
  { value: "unknown", label: "Not specified", hint: "Assessed as the petitioner, and the result says so" },
];

function RoleMenu({ value, onChange }: { value: PartyRole; onChange: (r: PartyRole) => void }) {
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState<PartyRole | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const current = ROLE_OPTIONS.find((o) => o.value === value) ?? ROLE_OPTIONS[ROLE_OPTIONS.length - 1];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] text-ink/55 transition hover:bg-ink/[0.05] hover:text-ink"
      >
        <span className="hidden sm:inline">Acting for</span>
        <span className="font-medium text-ink/80">{current.label}</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div
          role="listbox"
          aria-label="Acting for"
          className="absolute bottom-full left-0 z-30 mb-2 w-72 rounded-xl bg-surface p-1.5"
          style={{ boxShadow: "var(--elev-pop)" }}
        >
          <p className="px-2.5 pb-1 pt-1.5 text-xs font-medium text-ink/40">Acting for</p>
          <div onMouseLeave={() => setHover(null)}>
          {ROLE_OPTIONS.map((o) => {
            const on = value === o.value;
            const lit = (hover ?? value) === o.value;
            return (
              <motion.button
                whileTap={{ scale: 0.98 }}
                onMouseEnter={() => setHover(o.value)}
                onFocus={() => setHover(o.value)}
                key={o.value}
                type="button"
                role="option"
                aria-selected={on}
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
                className="relative flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left"
              >
                {lit && <GlidePill id="role-opt" className="rounded-lg bg-ink/[0.06]" />}
                <span className="relative mt-0.5 grid h-4 w-4 shrink-0 place-items-center text-gold-600">
                  {on && (
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5" aria-hidden>
                      <path d="M3.5 8.5l3 3 6-7" />
                    </svg>
                  )}
                </span>
                <span className="relative">
                  <span className="block text-sm font-medium text-ink">{o.label}</span>
                  <span className="block text-xs leading-snug text-ink/50">{o.hint}</span>
                </span>
              </motion.button>
            );
          })}
          </div>
        </div>
      )}
    </div>
  );
}

function OutOfScope({ res }: { res: QueryResponse }) {
  return (
    <section className="space-y-4">
      <div className="flex items-start gap-2 rounded-lg bg-gold-400/10 px-4 py-3 text-sm leading-relaxed text-ink/80">
        <span className="mt-0.5 shrink-0 rounded-full bg-gold-400/30 px-2 py-0.5 font-mono text-[11px] font-medium text-gold-700">
          Outside scope
        </span>
        <span>{res.message}</span>
      </div>

      <div className="panel">
        <p className="whitespace-pre-wrap leading-relaxed text-ink/85">{res.answer}</p>
      </div>

      {res.web_sources && res.web_sources.length > 0 && (
        <div className="panel">
          <h2 className="text-xs font-medium text-ink/55">Web sources</h2>
          <ol className="mt-3 space-y-2">
            {res.web_sources.map((sourceItem, i) => (
              <li key={i} className="flex gap-2 text-sm">
                <span className="shrink-0 tabular-nums text-ink/40">[{i + 1}]</span>
                <a href={sourceItem.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-gold-700 hover:underline">
                    {sourceItem.title || sourceItem.url}
                  </span>
                  <span className="block truncate text-xs text-ink/45">{sourceItem.url}</span>
                </a>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return <div className="panel text-ink/75">{children}</div>;
}
