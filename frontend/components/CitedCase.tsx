"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { useOpenJudgment } from "@/components/shelf/Judgment";
import { readable } from "@/lib/passage";
import { KIND_WORDS, caseTitle, kindOf } from "@/lib/shelf";

type Source = {
  court?: string;
  year?: number | null;
  outcome?: string;
  segment_role?: string;
  excerpt?: string;
  chunk_id?: string;
};

export type CaseLike = Source & {
  case_name: string;
  citation?: string;
  relevance?: string;
  referenced?: boolean;
  source?: Source;
};

export function CitedCase({ found, cited = false }: { found: CaseLike; cited?: boolean }) {
  const [open, setOpen] = useState(false);
  const openJudgment = useOpenJudgment();
  const passageId = useId();
  const source = found.source ?? found;
  const kind = kindOf(source.outcome);
  const read = () =>
    openJudgment({
      name: found.case_name,
      citation: found.citation,
      outcome: source.outcome,
      highlightId: source.chunk_id,
      cited,
    });

  return (
    <li className="border-t border-line py-4 first:border-t-0 first:pt-0">
      <button type="button" onClick={read} className="group flex w-full items-start gap-3.5 text-left">
        <i aria-hidden className={`k${kind} mini-book`} />
        <span className="min-w-0">
          <span className="block font-print text-[18px] font-semibold leading-snug decoration-red decoration-2 underline-offset-4 group-hover:underline">
            {caseTitle(found.case_name)}
          </span>
          <span className="block text-[15px] text-soft">
            {[found.citation || [source.court, source.year].filter(Boolean).join(" "), source.outcome && KIND_WORDS[kind]]
              .filter(Boolean)
              .join(". ")}
          </span>
        </span>
      </button>
      {found.relevance && <p className="mt-2 text-[16px]">{found.relevance}</p>}
      <div className="mt-1 flex flex-wrap gap-x-6">
        <button type="button" onClick={read} className="text-link min-h-[44px]">
          Read the judgment
        </button>
        {source.excerpt && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={passageId}
            onClick={() => setOpen((v) => !v)}
            className="plain-link inline-flex min-h-[44px] items-center gap-1.5 font-semibold"
          >
            {open ? "Hide the passage" : "Show the passage"}
            <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
          </button>
        )}
      </div>
      {source.excerpt && (
        <div id={passageId} className="unfold" data-open={open} inert={!open}>
          <div className="overflow-hidden">
            <blockquote className="mt-1 max-h-[340px] overflow-y-auto overscroll-contain bg-field px-4 py-3 font-print text-[17px] leading-[1.55]">
              {readable(source.excerpt).map((text) => (
                <p key={text} className="mb-2 last:mb-0">
                  {text}
                </p>
              ))}
            </blockquote>
          </div>
        </div>
      )}
    </li>
  );
}

export function CaseList({
  title,
  note,
  cases,
  cited,
  removed = 0,
  preview,
}: {
  title: string;
  note?: string;
  cases: CaseLike[];
  cited?: boolean;
  removed?: number;
  preview?: number;
}) {
  const [all, setAll] = useState(false);
  const shown = all || !preview ? cases : cases.slice(0, preview);
  return (
    <section>
      <h3 className="font-show text-[26px] leading-tight">{title}</h3>
      {note && <p className="mt-1 text-[15px] text-soft">{note}</p>}
      {removed > 0 && (
        <p className="mt-1 text-[15px] text-soft">
          {removed === 1 ? "One name that wasn’t" : `${removed} names that weren’t`} in the library{" "}
          {removed === 1 ? "was" : "were"} taken out.
        </p>
      )}
      <ul className="mt-4">
        {shown.map((found, i) => (
          <CitedCase key={`${found.citation}${i}`} found={found} cited={cited} />
        ))}
      </ul>
      {preview && cases.length > preview && (
        <button type="button" onClick={() => setAll((v) => !v)} className="btn-plain mt-1">
          {all ? "Show fewer" : `Show all ${cases.length}`}
        </button>
      )}
    </section>
  );
}

export const citesNone = (cases: CaseLike[]) => cases.length > 0 && cases.every((found) => found.referenced === false);

export function FoundCases({ cases, withheld }: { cases: CaseLike[]; withheld?: boolean }) {
  const cited = withheld ? [] : cases.filter((found) => found.referenced);
  const others = cases.filter((found) => !cited.includes(found));
  const compared = !withheld && others.every((found) => found.referenced === false);

  return (
    <div className="space-y-10">
      {cited.length > 0 && <CaseList title="Judgments it cites" cases={cited} cited preview={4} />}
      {others.length > 0 && (
        <CaseList
          title={cited.length > 0 ? "Also found" : "Judgments it found"}
          note={compared ? `The search turned ${others.length === 1 ? "this" : "these"} up, but the answer doesn’t cite ${others.length === 1 ? "it" : "them"}.` : undefined}
          cases={others}
          preview={4}
        />
      )}
    </div>
  );
}
