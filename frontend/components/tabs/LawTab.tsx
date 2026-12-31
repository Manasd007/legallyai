"use client";

import { useEffect, useRef, useState } from "react";
import { postJson } from "@/components/api";
import { UncheckedNote } from "@/components/AnswerCheck";
import { CaseList, type CaseLike } from "@/components/CitedCase";
import { CopyButton } from "@/components/CopyButton";
import { Progress, STAGES } from "@/components/Progress";
import { useSession, type Saved } from "@/components/session";
import { Composer } from "@/components/tabs/Composer";
import { TabIntro } from "@/components/tabs/TabIntro";
import { Failed } from "@/components/tabs/Turns";
import type { StoredMessage } from "@/components/tabs/types";
import { plainly } from "@/lib/errors";

type Statute = { act: string; section: string; what_it_governs: string; relevance: string };
type Found = {
  situation_summary: string;
  statutes: Statute[];
  note: string;
  related_cases: CaseLike[];
  weak_retrieval: boolean;
};

const EXAMPLES = [
  { label: "Bounced cheque", text: "A cheque I received bounced due to insufficient funds." },
  { label: "Deposit not returned", text: "My landlord won't return my security deposit after I vacated." },
  { label: "Bail", text: "I was arrested and want to apply for anticipatory bail." },
  { label: "Goods never delivered", text: "A company failed to deliver goods I paid for in advance." },
];

function hydrate(messages: StoredMessage[]): { question: string; found: Found | null } {
  const at = messages.findLastIndex((m) => m.role === "assistant" && Array.isArray(m.payload?.statutes));
  if (at < 0) return { question: "", found: null };
  const before = messages[at - 1];
  return { question: before?.role === "user" ? before.content : "", found: messages[at].payload as Found };
}

function groupByAct(statutes: Statute[]): [string, Statute[]][] {
  const acts = new Map<string, Statute[]>();
  for (const statute of statutes) acts.set(statute.act, [...(acts.get(statute.act) ?? []), statute]);
  return [...acts];
}

export function LawTab({ initialMessages }: { initialMessages?: StoredMessage[] }) {
  const { matter, setSituation, attach, commitConv, matterFailed } = useSession();
  const [seed] = useState(() => hydrate(initialMessages ?? []));
  const [question, setQuestion] = useState(seed.question);
  const [found, setFound] = useState<Found | null>(seed.found);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filled = useRef("");
  useEffect(() => {
    const untouched = question.trim() === "" || question === filled.current;
    if (untouched && !found) {
      filled.current = matter ?? "";
      setQuestion(filled.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matter]);

  async function find() {
    if (!question.trim() || loading) return;
    setSituation(question);
    setLoading(true);
    setError(null);
    setFound(null);
    try {
      const data = await postJson<Found & Saved>("/api/statutes", attach("statutes", { question }));
      commitConv("statutes", data);
      setFound(data);
    } catch (failure) {
      matterFailed();
      setError(plainly(failure));
    } finally {
      setLoading(false);
    }
  }

  const composer = (
    <Composer
      value={question}
      onChange={setQuestion}
      onSend={find}
      label="The facts"
      placeholder="Describe the facts, and it lists the Acts and sections that may apply."
      sendLabel="Find the law"
      canSend={!loading && question.trim().length > 0}
      small={!!found || loading}
    />
  );

  if (!found && !loading) {
    return (
      <TabIntro
        title="Which law applies?"
        text={question}
        composer={composer}
        notice={error ? <div className="mt-4"><Failed>{error}</Failed></div> : undefined}
        examples={EXAMPLES}
        onExample={setQuestion}
      />
    );
  }

  return (
    <div className="work gap-10 pb-14">
      {composer}
      {loading && <Progress stages={STAGES.statutes} />}
      {found && <Statutes found={found} />}
    </div>
  );
}

function Statutes({ found }: { found: Found }) {
  const acts = groupByAct(found.statutes);
  const copy = [
    found.situation_summary,
    ...found.statutes.map((s) => `${s.act}${s.section ? `, ${s.section}` : ""}\n  ${s.what_it_governs}`),
  ].join("\n");

  return (
    <article className="space-y-10">
      <div>
        <h2 className="text-[clamp(32px,4vw,56px)] leading-[1.03]">
          {found.statutes.length === 0
            ? "No Act or section stood out."
            : found.statutes.length === 1
              ? "One provision may apply."
              : `${found.statutes.length} provisions may apply.`}
        </h2>
        <p className="mt-3 max-w-[46rem] text-[18px]">
          {found.statutes.length ? found.situation_summary : "Add more about what happened. Specific facts give better results."}
        </p>
        {found.statutes.length > 0 && (
          <div className="mt-4">
            <UncheckedNote>One model wrote this list. Read each section in the Act before you rely on it.</UncheckedNote>
          </div>
        )}
      </div>

      {acts.map(([act, statutes], i) => (
        <section key={act}>
          <h3 className={`volume-flat k${i % 3} act-spine py-3 pl-[30px] pr-5 font-show text-[clamp(22px,2vw,30px)] leading-tight`}>
            {act}
          </h3>
          {statutes.map((statute) => (
            <div
              key={`${statute.section}${statute.what_it_governs}`}
              className="grid gap-x-8 gap-y-1 border-b border-line py-5 md:grid-cols-[11rem_1fr]"
            >
              <h4 className="font-print text-[21px] font-semibold leading-snug">{statute.section || "The whole Act"}</h4>
              <div className="max-w-[44rem]">
                <p className="text-[18px]">{statute.what_it_governs}</p>
                {statute.relevance && (
                  <p className="mt-2 text-soft">
                    <b className="font-semibold text-ink">Why it may apply:</b> {statute.relevance}
                  </p>
                )}
              </div>
            </div>
          ))}
        </section>
      ))}

      {found.note && <p className="max-w-[46rem] text-soft">{found.note}</p>}
      {found.statutes.length > 0 && <CopyButton text={copy} label="Copy the list" />}
      {found.related_cases.length > 0 && (
        <div className="max-w-[46rem]">
          <CaseList title="Judgments that deal with this" cases={found.related_cases} />
        </div>
      )}
    </article>
  );
}
