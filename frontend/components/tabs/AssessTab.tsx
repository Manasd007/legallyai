"use client";

import { ChevronDown, FileText, Paperclip, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { postForm, postJson } from "@/components/api";
import { VOICE_CALL, hydrate, type Base, type Seed } from "@/components/assess/hydrate";
import { Result } from "@/components/assess/Result";
import type { Item, PartyRole, QueryResponse } from "@/components/assess/types";
import { DocAnalysisView, type Analysis } from "@/components/DocAnalysis";
import { Progress, STAGES } from "@/components/Progress";
import { useSession, type Saved } from "@/components/session";
import { Composer } from "@/components/tabs/Composer";
import { TabIntro } from "@/components/tabs/TabIntro";
import { Asked, Failed, Reply, Turn, basisOf, type Answer } from "@/components/tabs/Turns";
import type { StoredMessage } from "@/components/tabs/types";
import { VoiceSummary } from "@/components/VoiceSummary";
import { LiveTurns } from "@/components/voice/LiveTurns";
import { useVoiceSession, type CallResult } from "@/components/voice/useVoiceSession";
import { VoiceBar } from "@/components/voice/VoiceBar";
import { useFollow } from "@/lib/motion";
import { plainly } from "@/lib/errors";
import { claimStart } from "@/lib/startRequest";

const EXAMPLES = [
  {
    label: "Dismissed without notice",
    text: "My employer terminated me without notice or any inquiry after 12 years of service. Can I challenge the dismissal?",
  },
  {
    label: "Land sale not honoured",
    text: "The trial court rejected my suit for specific performance of an agreement to sell land. Should I appeal?",
  },
  {
    label: "Tax reopened after four years",
    text: "A tax authority issued a reassessment notice four years after the original assessment. Is it valid?",
  },
];

const ACCEPT = ".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp,.bmp,.tiff,.gif";
const MAX_BYTES = 10 * 1024 * 1024;

const FULL_ASSESSMENT =
  /\b(?:full|complete|detailed|proper|whole)\s+(?:case\s+)?(?:assessment|analysis|report|evaluation|breakdown)\b|\b(?:run|give|do|show)\s+(?:me\s+)?(?:the|a|an)?\s*(?:full\s+)?assessment\b|\bassess\s+(?:my|the|this)\s+(?:case|matter|situation)\b/i;

type ChatReply = Saved & {
  answer: string;
  cited_cases?: Answer["cases"];
  weak_retrieval?: boolean;
  verification_status?: Answer["status"];
  sources_only?: boolean;
  validation?: { flagged?: string[] };
  mode?: string;
};
const isTalk = (item: Item) =>
  item.role === "assistant" && item.kind === "prediction" && item.data.category !== "legal";

const answerOf = (item: Item) =>
  item.role === "assistant" && item.kind === "prediction" ? (item.data.answer ?? "") : "";

const situationIn = ({ failed, your_position, summary, title }: Analysis) =>
  failed ? "" : (your_position || summary || title || "").trim();

function withDocument(list: Item[]): Item[] {
  const at = list.findLastIndex((item) => item.role === "assistant" && item.kind === "doc");
  return list.map((item, i) => (i === at ? ({ ...item, fact: true } as Item) : item));
}

type NewItem = Item extends infer T ? (T extends Item ? Omit<T, "id"> : never) : never;

export function AssessTab({ initialMessages }: { initialMessages?: StoredMessage[] }) {
  const { matter, sessionId, screen, setSituation, clearSituation, attach, commitConv, keepUnsaved, matterFailed, resetConv } = useSession();
  const [seed] = useState<Seed>(() => {
    let id = 0;
    return hydrate(initialMessages ?? [], () => ++id);
  });
  const lastId = useRef(seed.items.length);
  const begun = useRef<string | null>(null);
  const shown = usePathname() === "/workspace/assess";

  const [items, setItems] = useState<Item[]>(seed.items);
  const [input, setInput] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<keyof typeof STAGES | null>(null);
  const [docId, setDocId] = useState<string | null>(seed.docId);
  const [adding, setAdding] = useState(false);
  const [predicted, setPredicted] = useState(seed.predicted);
  const [partyRole, setPartyRole] = useState<PartyRole>(seed.role);
  const [base, setBase] = useState<Base | null>(seed.base);
  const [assessed, setAssessed] = useState<string | null>(seed.base?.text ?? null);
  const situationSet = useRef(seed.items.some((item) => item.role === "assistant" && !isTalk(item)));
  const botAudio = useRef<HTMLAudioElement>(null);
  const voice = useVoiceSession({ onComplete: (call) => absorbCall(call) });
  const thread = useFollow<HTMLDivElement>(items.length * 2 + (busy ? 1 : 0));

  useEffect(() => {
    if (matter && matter !== begun.current && input.trim() === "" && items.length === 0) setInput(matter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matter]);

  useEffect(() => {
    if (!matter || !shown || !screen || items.length > 0) return;
    const start = () => {
      if (document.visibilityState !== "visible" || !claimStart(sessionId)) return;
      begun.current = matter;
      setInput("");
      void assessFirst(matter, push({ role: "user", text: matter, fact: false }));
    };
    start();
    document.addEventListener("visibilitychange", start);
    return () => document.removeEventListener("visibilitychange", start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matter, shown, screen]);

  const push = (item: NewItem) => {
    const id = ++lastId.current;
    setItems((was) => [...was, { ...item, id } as Item]);
    return id;
  };
  const fail = (content: string, retry?: () => void) => push({ role: "assistant", kind: "error", content, retry });
  const drop = (id: number) => setItems((was) => was.filter((item) => item.id !== id));

  function rememberSituation(text: string) {
    if (situationSet.current) return;
    setSituation(text, true);
    situationSet.current = true;
  }

  async function attempt(kind: keyof typeof STAGES, work: () => Promise<void>) {
    setBusy(kind);
    try {
      await work();
    } catch (error) {
      matterFailed();
      const id = fail(plainly(error), () => {
        drop(id);
        void attempt(kind, work);
      });
    } finally {
      setBusy(null);
    }
  }

  async function assess(question: string, role: PartyRole, followUp = false) {
    const data = await postJson<QueryResponse & Saved>(
      "/api/query",
      attach("predict", { question, party_role: role, follow_up: followUp }),
    );
    if (data.follow_up) {
      await askFollowUp(question);
      return false;
    }
    commitConv("predict", data);
    push({ role: "assistant", kind: "prediction", data });
    const legal = data.category === "legal";
    if (legal) setPredicted(true);
    return legal;
  }

  async function assessFirst(facts: string, at: number) {
    const followUp = items.some(
      (item) => item.role === "assistant" && (item.kind === "text" || (isTalk(item) && !!answerOf(item))),
    );
    setBase({ text: facts, at });
    await attempt("assess", async () => {
      const legal = await assess(facts, partyRole, followUp).catch((error) => {
        if (!situationSet.current) setSituation(facts, true);
        throw error;
      });
      if (legal) {
        rememberSituation(facts);
        setAssessed(facts);
        return;
      }
      setBase(base);
      if (matter?.trim() === facts.trim()) clearSituation();
    });
  }

  async function askDocument(id: string, question: string) {
    const data = await postJson<Saved & { answer: string }>("/api/doc/chat", attach("predict", { doc_id: id, question }));
    commitConv("predict", data);
    push({ role: "assistant", kind: "text", content: data.answer, basis: "document" });
  }

  async function askFollowUp(question: string) {
    const history = items.flatMap((item) => {
      if (item.role === "user") return [{ role: "user", content: item.text }];
      if (item.kind === "text" && item.sourcesOnly) return [];
      const content = item.kind === "text" ? item.content : answerOf(item);
      return content ? [{ role: "assistant", content }] : [];
    });
    const data = await postJson<ChatReply>("/api/chat", attach("predict", { question, history }));
    commitConv("predict", data);
    const id = push({
      role: "assistant",
      kind: "text",
      content: data.answer,
      cases: data.cited_cases,
      weak: data.weak_retrieval,
      status: data.verification_status,
      flagged: data.validation?.flagged,
      sourcesOnly: data.sources_only,
      basis: basisOf(data.mode),
      retry: () => {
        drop(id);
        void attempt("research", () => askFollowUp(question));
      },
    });
  }

  async function readFile(picked: File): Promise<Analysis> {
    const form = new FormData();
    form.append("file", picked);
    form.append("session_id", sessionId);
    const analysis = await postForm<Analysis & Saved>("/api/doc/analyze", form);
    commitConv("predict", analysis);
    return analysis;
  }

  function factsIn(list: Item[]): string {
    const parts = base ? [base.text.trim()] : [];
    for (const item of list) {
      if (base && item.id <= base.at) continue;
      if (item.role === "user" && item.fact) parts.push(item.text.trim());
      if (item.role === "assistant" && item.kind === "doc" && item.fact) parts.push(situationIn(item.analysis));
      if (item.role === "assistant" && item.kind === "voice" && item.fact) parts.push((item.spoken ?? item.content).trim());
    }
    return [...new Set(parts.filter(Boolean))].join("\n\n");
  }

  async function assessAgain(label: string, { role = partyRole, list = items } = {}) {
    if (busy) return;
    const facts = factsIn(list);
    setItems(list);
    push({ role: "user", control: true, text: label, facts: facts || undefined });
    if (!facts) {
      fail("Write down what happened first, and then it can be assessed.");
      return;
    }
    await assessFacts(facts, role);
  }

  async function assessFacts(facts: string, role: PartyRole) {
    await attempt("assess", async () => {
      if (!(await assess(facts, role))) return;
      rememberSituation(facts);
      setAssessed(facts);
    });
  }

  async function addFact(text: string) {
    const added: Item = { id: ++lastId.current, role: "user", text, fact: true };
    const list = withDocument([...items, added]);
    const facts = factsIn(list);
    setItems(list.map((item) => (item.id === added.id ? { ...added, facts } : item)));
    await assessFacts(facts, partyRole);
  }

  function assessCall(id: number) {
    const list = withDocument(items).map((item) => {
      const spoken = item.id === id || (item.id === id - 1 && item.role === "user" && item.text !== VOICE_CALL);
      return spoken ? ({ ...item, fact: true } as Item) : item;
    });
    void assessAgain("Run a case assessment", { list });
  }

  function countAsFact(id: number, fact: boolean) {
    setItems((was) => (fact ? withDocument(was) : was).map((item) => (item.id === id ? ({ ...item, fact } as Item) : item)));
  }

  async function send() {
    const text = input.trim();
    if ((!text && !file) || busy) return;
    voice.clearProblem();
    const first = !items.some((item) => item.role === "user");
    setInput("");
    setFile(null);
    if (!first && !file && (predicted || docId || factsIn(items)) && FULL_ASSESSMENT.test(text)) {
      await assessAgain(text, { list: withDocument(items) });
      return;
    }
    if (docId && adding && !file) {
      await addFact(text);
      return;
    }
    const id = push({ role: "user", text, fileName: file?.name, fact: first && !!file && !!text });
    if (text && first && file) rememberSituation(text);

    if (file) {
      await attempt("document", async () => {
        const analysis = await readFile(file);
        setDocId(analysis.doc_id);
        setAdding(false);
        push({ role: "assistant", kind: "doc", analysis, fact: first && !!text });
        if (text) await attempt("research", () => askDocument(analysis.doc_id, text));
      });
    } else if (docId) {
      await attempt("research", () => askDocument(docId, text));
    } else if (predicted) {
      await attempt("research", () => askFollowUp(text));
    } else {
      await assessFirst(text, id);
    }
  }

  async function askAboutDocument(id: string, question: string) {
    if (busy) return;
    push({ role: "user", text: question });
    await attempt("research", () => askDocument(id, question));
  }

  async function absorbCall({ summary, citations, firstQuestion, spoken }: CallResult) {
    const question = firstQuestion || VOICE_CALL;
    push({ role: "user", text: question, fact: !base && question !== VOICE_CALL });
    push({ role: "assistant", kind: "voice", content: summary, citations, spoken, fact: !base });
    rememberSituation(question);
    const call = attach("predict", { question, summary, citations, spoken, tool: "predict" });
    const record = () => postJson<Saved>("/api/voice/record", call);
    try {
      const data = await record();
      commitConv("predict", data);
    } catch (error) {
      console.error(error);
      keepUnsaved(record);
    }
  }

  function retryOf(item: Item): (() => void) | undefined {
    if (item.role !== "assistant") return undefined;
    if (item.kind === "prediction") return () => void assessAgain("Try the assessment again");
    return item.kind === "text" || item.kind === "error" ? item.retry : undefined;
  }

  function rerunAs(role: PartyRole) {
    if (busy) return;
    setPartyRole(role);
    void assessAgain(
      role === "respondent" ? "Read it for the side answering the case" : "Read it for the side bringing the case",
      { role },
    );
  }

  function pickFile(picked: File | undefined) {
    if (!picked) return;
    if (picked.size > MAX_BYTES) fail("That file is over 10 MB. Please attach a smaller one.");
    else setFile(picked);
  }

  function startOver() {
    voice.clearProblem();
    setItems([]);
    setDocId(null);
    setPredicted(false);
    setBase(null);
    setAssessed(null);
    setPartyRole("unknown");
    clearSituation();
    setInput("");
    setFile(null);
    situationSet.current = false;
    resetConv("predict");
  }

  const lastAssessed = items.findLast((item) => item.role === "assistant" && (item.kind === "prediction" || item.kind === "voice"));
  const offerOn = !busy && lastAssessed?.role === "assistant" && lastAssessed.kind === "voice" ? lastAssessed.id : null;
  const facts = factsIn(items);
  const last = items.at(-1);
  const canRetry = last?.role === "assistant" && last.kind === "error" && !!last.retry;
  const factsChanged = !busy && !canRetry && offerOn === null && !!facts && facts !== assessed;
  const factsOpen = docId !== null || items.some((item) => item.role === "assistant" && item.kind === "voice");
  const canCount = (item: Item) =>
    item.role === "user" &&
    !item.control &&
    !!item.text &&
    item.text !== VOICE_CALL &&
    (base ? item.id > base.at : factsOpen);
  const lastDoc = items.findLast((item) => item.role === "assistant" && item.kind === "doc");
  const adds = docId !== null && !file && adding;
  const started = items.length > 0 || voice.phase !== "idle";
  const canClear = items.length > 0 && !busy && voice.phase === "idle";

  const composer =
    voice.phase === "idle" ? (
      <>
      {voice.problem && (
        <div className="mb-4">
          <Failed>{voice.problem}</Failed>
        </div>
      )}
        <Composer
          value={input}
          onChange={setInput}
          onSend={send}
          label={!docId || file ? "What happened" : adds ? "The fact to add" : "Your question about the document"}
          small={started}
          placeholder={docId && !file ? (adds ? "What else happened?" : "Ask about the document") : started ? "Ask about this, or add a fact" : "Write it the way you’d tell a friend: what happened, when, and what you want."}
          sendLabel={(started || file) && !adds ? "Send" : "Assess"}
          canSend={!busy && (input.trim().length > 0 || !!file)}
          onVoice={() => voice.start(botAudio.current)}
          above={docId && !file && <MessageKind adding={adding} onChange={setAdding} />}
          attached={file && <Attached name={file.name} onRemove={() => setFile(null)} />}
          tools={
            <>
              <AttachButton onPick={pickFile} wordy={!started} />
              <SidePicker value={partyRole} onChange={setPartyRole} />
            </>
          }
        />
      </>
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
    <div className="flex min-h-0 flex-1 flex-col">
      {started ? (
        <div className="work">
          <div ref={thread} className="flex-1 space-y-9 pb-10">
            {items.map((item) => (
              <Turn key={item.id}>
                <ItemView
                  item={item}
                  onCountAsFact={canCount(item) ? (fact) => countAsFact(item.id, fact) : undefined}
                  onFullAssessment={item.id === offerOn ? () => assessCall(item.id) : undefined}
                  onRerunAs={busy ? undefined : rerunAs}
                  onRetry={busy || item.id !== items.at(-1)?.id ? undefined : retryOf(item)}
                />
              </Turn>
            ))}
            {!busy && lastDoc?.role === "assistant" && lastDoc.kind === "doc" && (
              <DocumentNext analysis={lastDoc.analysis} onAssess={() => void assessAgain("Assess this document", { list: withDocument(items) })} onAsk={askAboutDocument} />
            )}
            {busy && (
              <Turn>
                <Progress key={busy + items.length} stages={STAGES[busy]} />
              </Turn>
            )}
            <LiveTurns turns={voice.turns} />
          </div>
          {canClear && <StartOver onClick={startOver} className="only-compact mb-6 self-start" />}
          <div className="sticky bottom-0 z-10 -mx-2 bg-panel px-2 pb-4 pt-3">
            {factsChanged && voice.phase === "idle" && (
              <button
                type="button"
                onClick={() => void assessAgain(assessed ? "Assess again with these facts" : "Assess these facts")}
                className="btn mb-3"
              >
                {assessed ? "Assess again with these facts" : "Assess these facts"}
              </button>
            )}
            {composer}
            {canClear && <StartOver onClick={startOver} className="hidden-compact mt-1" />}
          </div>
        </div>
      ) : (
        <TabIntro
          title="What happened?"
          text={input}
          composer={composer}
          matter={input.trim() === matter?.trim() ? null : matter}
          onUseMatter={() => matter && setInput(matter)}
          examples={EXAMPLES}
          onExample={setInput}
        />
      )}
      <audio ref={botAudio} autoPlay />
    </div>
  );
}

function ItemView({
  item,
  onCountAsFact,
  onFullAssessment,
  onRerunAs,
  onRetry,
}: {
  item: Item;
  onCountAsFact?: (fact: boolean) => void;
  onFullAssessment?: () => void;
  onRerunAs?: (role: PartyRole) => void;
  onRetry?: () => void;
}) {
  if (item.role === "user") {
    return (
      <Asked text={item.text} fileName={item.fileName} facts={item.facts}>
        {onCountAsFact && (
          <label className="mt-1 inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-[15px] text-soft">
            <input
              type="checkbox"
              checked={!!item.fact}
              onChange={(e) => onCountAsFact(e.target.checked)}
              className="h-5 w-5 accent-ink"
            />
            Count this as a fact when assessing
          </label>
        )}
      </Asked>
    );
  }
  switch (item.kind) {
    case "prediction":
      return <Result res={item.data} onRerunAs={onRerunAs} onRetry={onRetry} />;
    case "doc":
      return <DocAnalysisView analysis={item.analysis} />;
    case "voice":
      return (
        <VoiceSummary
          content={item.content}
          citations={item.citations}
          transcript={item.spoken !== undefined}
          onFullAssessment={onFullAssessment}
        />
      );
    case "error":
      return <Failed onRetry={onRetry}>{item.content}</Failed>;
    default:
      return <Reply {...item} onRetry={onRetry} />;
  }
}

function StartOver({ onClick, className }: { onClick: () => void; className: string }) {
  return (
    <button type="button" onClick={onClick} className={`plain-link min-h-[44px] text-[15px] text-soft ${className}`}>
      Clear this and start over
    </button>
  );
}

function Attached({ name, onRemove }: { name: string; onRemove: () => void }) {
  return (
    <div className="flex items-center gap-2 bg-field pl-4">
      <FileText className="h-5 w-5 shrink-0" strokeWidth={1.8} aria-hidden />
      <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
      <button type="button" onClick={onRemove} aria-label={`Remove ${name}`} className="btn-icon">
        <X className="h-5 w-5" strokeWidth={1.8} aria-hidden />
      </button>
    </div>
  );
}

function MessageKind({ adding, onChange }: { adding: boolean; onChange: (adding: boolean) => void }) {
  const kinds = [
    { label: "Ask about the document", value: false },
    { label: "Add a fact to the assessment", value: true },
  ];
  return (
    <fieldset className="mb-1 flex flex-wrap gap-x-6">
      <legend className="sr-only">What to do with your message</legend>
      {kinds.map(({ label, value }) => (
        <label key={label} className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-[16px]">
          <input
            type="radio"
            name="message-kind"
            checked={adding === value}
            onChange={() => onChange(value)}
            className="h-5 w-5 accent-ink"
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

function AttachButton({ onPick, wordy }: { onPick: (file: File | undefined) => void; wordy: boolean }) {
  const field = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => field.current?.click()}
        aria-label="Attach a document"
        title="Attach a document"
        className={wordy ? "-ml-2 flex h-11 items-center gap-2 px-2 transition-colors hover:bg-ink/10" : "btn-icon"}
      >
        <Paperclip className="h-5 w-5 shrink-0" strokeWidth={1.8} aria-hidden />
        {wordy && <span className="max-sm:hidden">Attach a document</span>}
      </button>
      <input
        ref={field}
        type="file"
        accept={ACCEPT}
        aria-label="Document to attach"
        className="hidden"
        onChange={(e) => {
          onPick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </>
  );
}

function SidePicker({ value, onChange }: { value: PartyRole; onChange: (role: PartyRole) => void }) {
  return (
    <span className="relative inline-flex min-w-0 items-center">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as PartyRole)}
        aria-label="Which side you are on"
        className="h-11 max-w-[56vw] cursor-pointer appearance-none truncate bg-transparent pl-2 pr-8 text-[16px] hover:bg-ink/10"
      >
        <option value="unknown">I haven’t said which side I’m on</option>
        <option value="filer">I’m bringing the case (petitioner)</option>
        <option value="respondent">I’m answering the case (respondent)</option>
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 h-4 w-4" aria-hidden />
    </span>
  );
}

function DocumentNext({
  analysis,
  onAssess,
  onAsk,
}: {
  analysis: Analysis;
  onAssess: () => void;
  onAsk: (id: string, question: string) => void;
}) {
  const questions = analysis.suggested_questions.slice(0, 4);
  const readable = !!situationIn(analysis);
  if (!questions.length && !readable) return null;
  return (
    <section className="grid gap-x-[clamp(28px,4vw,64px)] gap-y-5 bg-field px-[clamp(18px,3vw,44px)] py-8 xl:grid-cols-[1fr_1.4fr]">
      <div>
        <h3 className="font-show text-[28px] leading-tight">What next with this document?</h3>
        {readable && (
          <>
            <p className="mt-2">Find Supreme Court judgments with similar facts and see how they ended.</p>
            <button type="button" onClick={onAssess} className="btn mt-4">
              Assess this document
            </button>
          </>
        )}
        {analysis.document_saved && (
          <p className="mt-4 text-[15px] text-soft">The document’s text is saved with this matter.</p>
        )}
      </div>
      {questions.length > 0 && (
        <ul className="questions self-start">
          {questions.map((question) => (
            <li key={question}>
              <button type="button" onClick={() => onAsk(analysis.doc_id, question)} className="w-full">
                {question}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
