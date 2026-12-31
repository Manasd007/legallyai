"use client";

import { ShieldAlert } from "lucide-react";
import { useState, type ReactNode } from "react";
import { UncheckedNote } from "@/components/AnswerCheck";
import { postJson } from "@/components/api";
import { UnreadPages, type PageReport } from "@/components/UnreadPages";
import { plainly } from "@/lib/errors";

type Deadline = { action: string; due: string; urgency: "critical" | "important" | "routine" };
type OcrQuality = {
  engines: string[];
  pages: number;
  mean_confidence: number | null;
  low_confidence_lines: { page: number; text: string; confidence: number }[];
  low_confidence_count: number;
  translated: boolean;
};

export type Analysis = {
  doc_id: string;
  filename: string;
  char_count: number;
  document_type: string;
  title: string;
  summary: string;
  your_position: string;
  parties: { name: string; role: string }[];
  key_dates: { label: string; date: string }[];
  deadlines: Deadline[];
  amounts: { label: string; amount: string }[];
  key_points: { heading: string; detail: string }[];
  glossary: { term: string; definition: string }[];
  obligations: string[];
  your_options: { option: string; detail: string }[];
  recommended_actions: string[];
  risks_or_flags: string[];
  governing_law: string;
  confidence: string;
  suggested_questions: string[];
  injection_warning: string;
  truncated: boolean;
  ocr: boolean;
  ocr_quality?: OcrQuality | null;
  page_report?: PageReport | null;
  failed?: boolean;
  document_saved?: boolean;
};

const HEADING = "font-show text-[clamp(26px,2.4vw,34px)] leading-tight";

export function DocAnalysisView({ analysis }: { analysis: Analysis }) {
  const named = analysis.title && analysis.title !== analysis.filename;
  const title = (named ? analysis.title : analysis.document_type) || analysis.filename;
  const repeats = title.toLowerCase() === analysis.document_type?.toLowerCase();
  const { recommended_actions: actions, your_options: options, key_points: points, obligations, risks_or_flags: risks } = analysis;
  return (
    <article className="space-y-[clamp(32px,4vw,56px)]">
      {analysis.injection_warning && (
        <p role="alert" className="flex max-w-[50rem] gap-3 bg-mark px-5 py-4 text-markink">
          <ShieldAlert className="h-6 w-6 shrink-0" strokeWidth={1.8} aria-hidden />
          <span>
            <b className="font-semibold">Be careful with this file.</b> {analysis.injection_warning}
          </span>
        </p>
      )}

      <UnreadPages report={analysis.page_report} />

      <div className="grid gap-x-[clamp(28px,4vw,64px)] gap-y-10 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <div>
            <h2 className="text-[clamp(32px,4vw,56px)] leading-[1.03]">{title}</h2>
            <p className="mt-2 text-soft">
              {repeats ? analysis.filename : analysis.document_type}, {analysis.char_count.toLocaleString("en-IN")} characters.
              {analysis.ocr && " It was a scan or a photo, so the text was read by computer."}
              {analysis.truncated && " It is long, so only the first part was read."}
            </p>
          </div>
          <p className="max-w-[44rem] text-[18px] leading-[1.55]">{analysis.summary}</p>
          <UncheckedNote>One model read this document. Compare dates and amounts with the paper itself.</UncheckedNote>
          {analysis.ocr && analysis.ocr_quality && <ScanNotice quality={analysis.ocr_quality} />}
          {analysis.your_position && (
            <section className="max-w-[44rem]">
              <h3 className={HEADING}>Where this leaves you</h3>
              <p className="mt-2 font-print text-[clamp(20px,1.6vw,24px)] leading-[1.45]">{analysis.your_position}</p>
              {analysis.confidence && (
                <p className="mt-2 text-[15px] text-soft">How sure the reading is: {analysis.confidence}.</p>
              )}
            </section>
          )}
        </div>
        <FactSheet analysis={analysis} />
      </div>

      {analysis.deadlines.length > 0 && <Deadlines items={analysis.deadlines} />}

      {(actions.length > 0 || options.length > 0) && (
        <div className="grid gap-x-[clamp(28px,4vw,64px)] gap-y-10 xl:grid-cols-2">
          {actions.length > 0 && (
            <section>
              <h3 className={HEADING}>What to do next</h3>
              <p className="mt-1 text-soft">The most pressing first. Check them with an advocate.</p>
              <ol className="mt-4 list-decimal space-y-2.5 pl-6 text-[18px] marker:font-semibold">
                {actions.map((step) => (
                  <li key={step} className="pl-1.5">
                    {step}
                  </li>
                ))}
              </ol>
            </section>
          )}
          {options.length > 0 && (
            <section>
              <h3 className={HEADING}>What you could do</h3>
              <p className="mt-1 text-soft">Going only by this document. These are options, not advice.</p>
              <Pairs pairs={options.map((o) => [o.option, o.detail])} />
            </section>
          )}
        </div>
      )}

      {(points.length > 0 || obligations.length > 0 || risks.length > 0) && (
        <div className="factor-columns border-t-2 border-ink">
          {risks.length > 0 && (
            <section className="py-5">
              <h3 className={HEADING}>Watch out for</h3>
              <Points items={risks} />
            </section>
          )}
          {obligations.length > 0 && (
            <section className="py-5">
              <h3 className={HEADING}>What you have to do under it</h3>
              <Points items={obligations} />
            </section>
          )}
          {points.length > 0 && (
            <section className="py-5">
              <h3 className={HEADING}>What it says</h3>
              <Pairs pairs={points.map((p) => [p.heading, p.detail])} />
            </section>
          )}
        </div>
      )}

      {analysis.glossary.length > 0 && <Terms docId={analysis.doc_id} glossary={analysis.glossary} />}
    </article>
  );
}

function Points({ items }: { items: string[] }) {
  return (
    <ul className="mt-3 list-disc space-y-2 pl-5">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

function Pairs({ pairs }: { pairs: [string, string][] }) {
  return (
    <ul className="mt-4 space-y-4">
      {pairs.map(([name, detail]) => (
        <li key={name + detail}>
          {name && <h4 className="font-semibold">{name}</h4>}
          {detail && <p className="text-soft">{detail}</p>}
        </li>
      ))}
    </ul>
  );
}

function FactSheet({ analysis }: { analysis: Analysis }) {
  const { parties, key_dates: dates, amounts, governing_law: law } = analysis;
  if (!parties.length && !dates.length && !amounts.length && !law) return null;
  return (
    <div className="paper self-start bg-panel px-[clamp(18px,2.2vw,32px)] py-6">
      {parties.length > 0 && (
        <SheetPart title="Who is in it">
          {parties.map((party) => (
            <li key={party.name + party.role}>
              <span className="font-semibold">{party.name}</span>
              {party.role && <span className="block text-soft">{party.role}</span>}
            </li>
          ))}
        </SheetPart>
      )}
      {dates.length > 0 && (
        <SheetPart title="Dates">
          {dates.map((date) => (
            <SheetRow key={date.label + date.date} name={date.label || "Date"} value={date.date} />
          ))}
        </SheetPart>
      )}
      {amounts.length > 0 && (
        <SheetPart title="Money">
          {amounts.map((money) => (
            <SheetRow key={money.label + money.amount} name={money.label || "Amount"} value={money.amount} />
          ))}
        </SheetPart>
      )}
      {law && (
        <SheetPart title="The law it is under">
          <li>{law}</li>
        </SheetPart>
      )}
    </div>
  );
}

function SheetPart({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-b border-line py-4 first:pt-0 last:border-b-0 last:pb-0">
      <h3 className="text-[15px] font-semibold text-soft">{title}</h3>
      <ul className="mt-2 space-y-2 font-print text-[18px] leading-snug">{children}</ul>
    </section>
  );
}

function SheetRow({ name, value }: { name: string; value: string }) {
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-5">
      <span>{name}</span>
      <span className="font-semibold">{value}</span>
    </li>
  );
}

const URGENCY = { critical: "Urgent", important: "Important", routine: "Routine" };

function Deadlines({ items }: { items: Deadline[] }) {
  return (
    <section className="bg-mark px-[clamp(18px,3vw,44px)] py-7 text-markink">
      <h3 className={HEADING}>Time limits</h3>
      <p className="mt-1">Missing one of these can have legal consequences. Check each date against the paper itself.</p>
      <ul className="mt-4">
        {items.map((item) => (
          <li
            key={item.action + item.due}
            className="grid gap-x-8 border-t border-current/30 py-3 md:grid-cols-[minmax(9rem,1fr)_3fr_auto]"
          >
            <span className="font-print text-[20px] font-semibold leading-snug">{item.due || "No date given"}</span>
            <span className="text-[18px]">{item.action}</span>
            <span className={item.urgency === "critical" ? "font-semibold" : ""}>
              {URGENCY[item.urgency] ?? URGENCY.important}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ScanNotice({ quality }: { quality: OcrQuality }) {
  const readByAi = quality.engines.includes("vision_llm");
  const unclear = quality.low_confidence_count;
  if (unclear === 0 && !readByAi && !quality.translated) return null;
  const more = unclear - quality.low_confidence_lines.length;

  return (
    <div className="max-w-[44rem] bg-field px-5 py-4">
      <p>
        <b className="font-semibold">Check this against your original.</b>{" "}
        {unclear > 0 && `${unclear === 1 ? "One line was" : `${unclear} lines were`} hard to read. `}
        {readByAi && "Some pages were read by an AI model, which can make small mistakes. "}
        {quality.translated && "The text was translated into English first. "}
        Compare every amount, date, name and section number with the paper before you rely on it.
      </p>
      {unclear > 0 && (
        <details className="mt-2">
          <summary className="text-link min-h-[44px] w-fit cursor-pointer">Show the unclear lines</summary>
          <ul className="mt-2 space-y-1.5 font-print">
            {quality.low_confidence_lines.map((line) => (
              <li key={`${line.page}${line.text}`}>
                <span className="text-soft">
                  Page {line.page}, {Math.round(line.confidence * 100)}% sure:
                </span>{" "}
                {line.text}
              </li>
            ))}
            {more > 0 && <li className="text-soft">And {more} more.</li>}
          </ul>
        </details>
      )}
    </div>
  );
}

function Terms({ docId, glossary }: { docId: string; glossary: Analysis["glossary"] }) {
  const [open, setOpen] = useState<{ term: string; text?: string } | null>(null);

  async function explain(term: string) {
    if (open?.term === term) {
      setOpen(null);
      return;
    }
    setOpen({ term });
    const text = await postJson<{ explanation: string }>("/api/doc/term", { doc_id: docId, term }).then(
      (data) => data.explanation,
      (error) => (plainly(error, "That couldn’t be explained just now.")),
    );
    setOpen((now) => (now?.term === term ? { term, text } : now));
  }

  return (
    <section>
      <h3 className={HEADING}>What the legal words mean</h3>
      <dl className="mt-4 grid gap-x-[clamp(28px,4vw,64px)] md:grid-cols-2">
        {glossary.map(({ term, definition }) => {
          const shown = open?.term === term;
          return (
            <div key={term} className="border-t border-line py-4">
              <dt className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span className="font-print text-[20px] font-semibold">{term}</span>
                <button
                  type="button"
                  aria-expanded={shown}
                  aria-label={`${shown ? "Hide" : "Explain more"}: ${term}`}
                  onClick={() => explain(term)}
                  className="text-link min-h-[44px]"
                >
                  {shown ? "Hide" : "Explain more"}
                </button>
              </dt>
              {definition && <dd>{definition}</dd>}
              {shown && (
                <dd role="status" className="mt-2 bg-field px-4 py-3">
                  {open.text ?? "Looking it up in your document…"}
                </dd>
              )}
            </div>
          );
        })}
      </dl>
    </section>
  );
}
