"use client";

import { useRef, useState } from "react";
import { postJson } from "@/components/api";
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

type Message = Answer & { role: "user" | "assistant"; voiceCitations?: string[]; spoken?: string; failed?: boolean };

const EXAMPLES = [
  { label: "Dismissal without an inquiry", text: "Can an employer dismiss an employee without an inquiry?" },
  { label: "Enforcing a land sale", text: "When can a suit for specific performance of a sale agreement succeed?" },
  { label: "Tax reassessment", text: "What are the grounds to challenge a tax reassessment notice?" },
  { label: "Bail before arrest", text: "Is anticipatory bail available for economic offences?" },
];

function hydrate(messages: StoredMessage[]): Message[] {
  return messages.map(({ role, content, payload }) =>
    role === "user"
      ? { role, content }
      : {
          role,
          content,
          cases: payload?.cited_cases,
          weak: payload?.weak_retrieval,
          caution: payload?.grounding_caution,
          status: payload?.verification_status,
          flagged: payload?.validation?.flagged,
          sourcesOnly: payload?.sources_only,
          basis: basisOf(payload?.mode),
          voiceCitations: payload?.voice_citations,
          spoken: payload?.spoken,
        },
  );
}

const answered = ({ failed, sourcesOnly }: Message) => !failed && !sourcesOnly;

export function AskTab({ initialMessages }: { initialMessages?: StoredMessage[] }) {
  const { matter, setSituation, attach, commitConv, keepUnsaved, matterFailed } = useSession();
  const [messages, setMessages] = useState<Message[]>(() => hydrate(initialMessages ?? []));
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const botAudio = useRef<HTMLAudioElement>(null);
  const voice = useVoiceSession({ onComplete: (call) => absorbCall(call) });
  const thread = useFollow<HTMLDivElement>(messages.length * 2 + (loading ? 1 : 0));

  const add = (...more: Message[]) => setMessages((was) => [...was, ...more]);

  async function ask(text: string, earlier = messages) {
    const question = text.trim();
    if (!question || loading) return;
    voice.clearProblem();
    if (earlier.length === 0) setSituation(question);
    const history = earlier.filter(answered).map(({ role, content }) => ({ role, content }));
    setMessages([...earlier, { role: "user", content: question }]);
    setInput("");
    setLoading(true);
    try {
      const data = await postJson<{
        answer: string;
        cited_cases?: Answer["cases"];
        weak_retrieval?: boolean;
        grounding_caution?: boolean;
        verification_status?: Answer["status"];
        sources_only?: boolean;
        validation?: { flagged?: string[] };
        mode?: string;
      } & Saved>("/api/chat", attach("assistant", { question, history }));
      commitConv("assistant", data);
      add({
        role: "assistant",
        content: data.answer,
        cases: data.cited_cases,
        weak: data.weak_retrieval,
        caution: data.grounding_caution,
        status: data.verification_status,
        flagged: data.validation?.flagged,
        sourcesOnly: data.sources_only,
        basis: basisOf(data.mode),
      });
    } catch (error) {
      matterFailed();
      add({
        role: "assistant",
        failed: true,
        content: plainly(error),
      });
    } finally {
      setLoading(false);
    }
  }

  function retryLast() {
    const at = messages.findLastIndex((message) => message.role === "user");
    if (at >= 0) void ask(messages[at].content, messages.slice(0, at));
  }

  async function absorbCall({ summary, citations, firstQuestion, spoken }: CallResult) {
    const question = firstQuestion || "Voice call";
    if (messages.length === 0) setSituation(question);
    add({ role: "user", content: question }, { role: "assistant", content: summary, voiceCitations: citations, spoken });
    const call = attach("assistant", { question, summary, citations, spoken, tool: "assistant" });
    const record = () => postJson<Saved>("/api/voice/record", call);
    try {
      const data = await record();
      commitConv("assistant", data);
    } catch (error) {
      console.error(error);
      keepUnsaved(record);
    }
  }

  const idle = voice.phase === "idle";
  const started = messages.length > 0 || !idle;

  const composer = idle ? (
    <>
      {voice.problem && (
        <div className="mb-4">
          <Failed>{voice.problem}</Failed>
        </div>
      )}
      <Composer
        value={input}
        onChange={setInput}
        onSend={() => ask(input)}
        label="Your question"
        small={started}
        placeholder={started ? "Ask a follow-up" : "Ask about a point of law. The answer names the judgments it relies on."}
        sendLabel="Ask"
        canSend={!loading && input.trim().length > 0}
        onVoice={() => voice.start(botAudio.current)}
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
            {messages.map((message, i) => (
              <Turn key={i}>
                <MessageView message={message} onRetry={!loading && i === messages.length - 1 ? retryLast : undefined} />
              </Turn>
            ))}
            {loading && (
              <Turn>
                <Progress stages={STAGES.research} />
              </Turn>
            )}
            <LiveTurns turns={voice.turns} />
          </div>
          <div className="sticky bottom-0 z-10 -mx-2 bg-panel px-2 pb-4 pt-3">{composer}</div>
        </div>
      ) : (
        <TabIntro
          title="What do you want to know?"
          text={input}
          composer={composer}
          matter={matter}
          onUseMatter={() => matter && ask(matter)}
          examples={EXAMPLES}
          onExample={setInput}
        />
      )}
      <audio ref={botAudio} autoPlay />
    </div>
  );
}

function MessageView({ message, onRetry }: { message: Message; onRetry?: () => void }) {
  if (message.role === "user") return <Asked text={message.content} />;
  if (message.failed) return <Failed onRetry={onRetry}>{message.content}</Failed>;
  if (message.voiceCitations) {
    return (
      <VoiceSummary content={message.content} citations={message.voiceCitations} transcript={message.spoken !== undefined} />
    );
  }
  return <Reply {...message} onRetry={onRetry} />;
}
