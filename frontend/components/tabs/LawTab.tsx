"use client";

import { useEffect, useState } from "react";
import { ScalesIcon } from "@/components/ui";
import { AgentProgress, ResultSkeleton, STAGES } from "@/components/Progress";
import { useSession } from "@/components/session";
import { FadeUp, MaskReveal } from "@/components/motion";
import { CopyButton } from "@/components/CopyButton";
import { postJson } from "@/components/api";
import { TabIntro } from "@/components/tabs/TabIntro";
import type { StoredMessage } from "@/components/tabs/types";

type Statute = { act: string; section: string; what_it_governs: string; relevance: string };
type Related = {
  case_name: string;
  citation: string;
  court: string;
  year: number | null;
  outcome: string;
  similarity: number;
};
type Result = {
  situation_summary: string;
  statutes: Statute[];
  note: string;
  related_cases: Related[];
  weak_retrieval: boolean;
};

const EXAMPLES = [
  "A cheque I received bounced due to insufficient funds.",
  "My landlord won't return my security deposit after I vacated.",
  "I was arrested and want to apply for anticipatory bail.",
  "A company failed to deliver goods I paid for in advance.",
];

function hydrate(messages: StoredMessage[]): { question: string; res: Result | null } {
  let question = "";
  let res: Result | null = null;
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (m.role === "assistant" && m.payload && Array.isArray(m.payload.statutes)) {
      res = m.payload as Result;

      const prev = messages[i - 1];
      if (prev?.role === "user") question = prev.content;
    }
  }
  return { question, res };
}

export function LawTab({ initialMessages }: { initialMessages?: StoredMessage[] }) {
  const { matter, setSituation, attach, commitConv } = useSession();
  const seed = initialMessages ? hydrate(initialMessages) : { question: "", res: null };
  const [question, setQuestion] = useState(seed.question);
  const [loading, setLoading] = useState(false);
  const [res, setRes] = useState<Result | null>(seed.res);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (matter && question.trim() === "" && !res) setQuestion(matter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matter]);

  async function submit() {
    if (!question.trim()) return;
    setSituation(question);
    setLoading(true);
    setError(null);
    setRes(null);
    try {
      const data = await postJson<Result & { conversation_id?: string }>(
        "/api/statutes",
        attach("statutes", { question }),
      );
      commitConv("statutes", data.conversation_id);
      setRes(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setLoading(false);
    }
  }

  const inputCard = (
    <div className="composer">
      <textarea
        className="block w-full resize-none border-0 bg-transparent px-4 pb-1 pt-4 text-[15px] leading-relaxed text-ink outline-none placeholder:text-ink/35"
        rows={2}
        placeholder="e.g. A cheque I received for Rs 5 lakh bounced due to insufficient funds…"
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
      />
      <div className="flex items-center justify-end gap-3 px-2 pb-2">
        <button className="btn-primary rounded-full px-4 py-2" onClick={submit} disabled={loading || !question.trim()}>
          {loading ? "Identifying…" : "Identify provisions"}
        </button>
      </div>
    </div>
  );

  if (!res && !loading) {
    return (
      <TabIntro
        title="Statute Finder"
        subtitle="Describe a set of facts to identify the governing Acts and sections, what each provides, and the Supreme Court judgments that apply them."
        composer={inputCard}
        notice={
          error ? (
            <p className="mt-4 rounded-lg border border-red-400/25 bg-red-500/[0.06] px-4 py-3 text-sm text-red-700 dark:text-red-300">
              {error}
            </p>
          ) : undefined
        }
        examples={EXAMPLES.map((ex) => ({ label: ex, onClick: () => setQuestion(ex) }))}
      />
    );
  }

  return (
    <div className="w-full">
      {inputCard}

      {loading && (
        <div className="mt-8">
          <AgentProgress stages={STAGES.statutes} />
          <ResultSkeleton />
        </div>
      )}

      {res && (
        <FadeUp className="mt-8 space-y-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink/45">
              {res.statutes.length} law{res.statutes.length === 1 ? "" : "s"} that may apply
            </span>
            {res.statutes.length > 0 && (
              <CopyButton
                label="Copy statutes"
                text={[
                  res.situation_summary,
                  ...res.statutes.map(
                    (s) => `${s.act}${s.section ? `, ${s.section}` : ""}\n  ${s.what_it_governs}`,
                  ),
                ].join("\n")}
              />
            )}
          </div>
          {res.situation_summary && (
            <div className="card">
              <div className="text-xs font-medium text-ink/50">
                Summary
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink/75">{res.situation_summary}</p>
            </div>
          )}

          {res.statutes.length > 0 ? (
            <div className="divide-y divide-ink/10 border-y border-ink/10">
              {res.statutes.map((s, i) => (
                <MaskReveal key={i} delay={0.08 + Math.min(i, 6) * 0.07} className="py-5">
                  <div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <span className="font-serif text-lg font-semibold text-ink">{s.act}</span>
                        {s.section && (
                          <span className="rounded-lg bg-gold-400/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-gold-700">
                            {s.section}
                          </span>
                        )}
                      </div>
                      <p className="mt-2 text-sm leading-relaxed text-ink/75">{s.what_it_governs}</p>
                      {s.relevance && (
                        <p className="mt-2 text-sm text-ink/65">
                          <span className="font-medium text-ink/80">Relevance:</span> {s.relevance}
                        </p>
                      )}
                    </div>
                  </div>
                </MaskReveal>
              ))}
            </div>
          ) : (
            <div className="card text-sm text-ink/70">
              No governing provision could be identified from the matched judgments. Add more detail
              about the facts; specific facts produce more precise results.
            </div>
          )}

          {res.note && (
            <p className="rounded-lg bg-ink/[0.04] p-3 text-xs leading-relaxed text-ink/60">{res.note}</p>
          )}

          {res.related_cases.length > 0 && (
            <div className="card">
              <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-ink">
                <ScalesIcon className="h-5 w-5 text-gold-600" /> Related judgments
              </h2>
              <ul className="mt-3 space-y-2">
                {res.related_cases.map((c, i) => (
                  <li
                    key={i}
                    className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm transition hover:bg-ink/[0.04]"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-ink">{c.case_name}</div>
                      <div className="text-xs text-ink/50">{c.citation || `${c.court} ${c.year ?? ""}`}</div>
                    </div>
                    <span className="shrink-0 text-xs tabular-nums text-ink/45">
                      {Math.round(c.similarity * 100)}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </FadeUp>
      )}
    </div>
  );
}
