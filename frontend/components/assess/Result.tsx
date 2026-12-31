import { CheckNote, FlaggedList, SourcesOnlyNotice, UncheckedNote } from "@/components/AnswerCheck";
import { CaseList } from "@/components/CitedCase";
import { CopyButton } from "@/components/CopyButton";
import { Factors } from "@/components/assess/Factors";
import { Method } from "@/components/assess/Method";
import { Outlook } from "@/components/assess/Outlook";
import { countsSentence, headline, meaning, standingOf } from "@/components/assess/standing";
import { UNCHECKED } from "@/components/tabs/Turns";
import type { PartyRole, QueryResponse, Standing } from "@/components/assess/types";

type Actions = { onRerunAs?: (role: PartyRole) => void; onRetry?: () => void };

export function Result({ res, onRerunAs, onRetry }: Actions & { res: QueryResponse }) {
  if (res.category === "not_legal") {
    return res.out_of_scope && res.answer ? <OutsideTheShelf res={res} /> : <p className="max-w-[46rem]">{res.message}</p>;
  }
  if (res.category === "general_legal") {
    return (
      <div className="space-y-5">
        <p className="max-w-[46rem] whitespace-pre-wrap text-[18px] leading-[1.55]">{res.answer}</p>
        <UncheckedNote>{UNCHECKED.general}</UncheckedNote>
      </div>
    );
  }
  const st = standingOf(res);
  const rerun = res.standing ? onRerunAs : undefined;
  return res.sources_only ? (
    <HeldBack res={res} st={st} onRetry={onRetry} onRerunAs={rerun} />
  ) : (
    <Assessment res={res} st={st} onRerunAs={rerun} />
  );
}

function reportLines(st: Standing): string[] {
  return [
    headline(st),
    [countsSentence(st), meaning(st)].filter(Boolean).join(" "),
    st.lean === "unclear" && st.abstain_reasons.length
      ? `Why there is no outlook: ${st.abstain_reasons.map((reason) => reason.text).join(" ")}`
      : "",
    "This shows how similar cases ended. It is not a prediction of yours, and it is not legal advice.",
  ];
}

function caseLines(title: string, cases: { case_name: string; citation?: string }[] = []): string {
  return cases.length ? `\n${title}\n${cases.map((c) => `- ${c.case_name} ${c.citation ?? ""}`.trim()).join("\n")}` : "";
}

function Assessment({ res, st, onRerunAs }: Actions & { res: QueryResponse; st: Standing }) {
  const factors = res.key_factors ?? [];
  const steps = res.what_would_strengthen ?? [];
  const cited = res.cited_cases ?? [];
  const report = [
    ...reportLines(st),
    res.situation_summary ? `\nFacts\n${res.situation_summary}` : "",
    res.reasoning ? `\nAnalysis\n${res.reasoning}` : "",
    caseLines("Judgments it cites", cited),
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <article className="space-y-[clamp(36px,4.5vw,64px)]">
      <Outlook st={st} onRerunAs={onRerunAs} />

      {(res.reasoning || cited.length > 0) && (
        <div className="grid gap-x-[clamp(28px,4vw,64px)] gap-y-10 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-5">
            {res.reasoning && (
              <>
                <h3 className="font-show text-[32px] leading-tight">The analysis</h3>
                <p className="max-w-[44rem] whitespace-pre-wrap text-[18px] leading-[1.6]">{res.reasoning}</p>
                <div className="max-w-[44rem]">
                  <CheckNote status={res.verification_status} />
                </div>
                {res.verification_status === "caution" && <FlaggedList flagged={res.validation?.flagged} />}
              </>
            )}
          </div>
          {cited.length > 0 && (
            <CaseList title="Judgments it cites" cases={cited} cited removed={res.verification?.fabricated_count} preview={3} />
          )}
        </div>
      )}

      {factors.length > 0 && <Factors factors={factors} />}

      {steps.length > 0 && (
        <section className="bg-field px-[clamp(18px,3vw,44px)] py-8">
          <h3 className="font-show text-[32px] leading-tight">What would make your case stronger</h3>
          <p className="mt-1 text-soft">Gather what you can, and go through it with an advocate.</p>
          <ul className="mt-5 max-w-[50rem] list-disc space-y-2.5 pl-6 text-[18px]">
            {steps.map((step) => (
              <li key={step} className="pl-1.5">
                {step}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="space-y-5">
        {res.prediction_signals && <Method st={st} signals={res.prediction_signals} />}
        <CopyButton text={report} label="Copy this assessment" />
      </div>
    </article>
  );
}

function HeldBack({ res, st, onRetry, onRerunAs }: Actions & { res: QueryResponse; st: Standing }) {
  const sources = res.sources ?? [];
  const notice = res.notice ?? "The written analysis couldn’t be checked against the judgments, so it isn’t shown.";
  const report = [...reportLines(st), notice, caseLines("Judgments it found", sources)].filter(Boolean).join("\n");

  return (
    <article className="space-y-[clamp(32px,4vw,56px)]">
      <SourcesOnlyNotice notice={notice} onRetry={onRetry} />
      <Outlook st={st} onRerunAs={onRerunAs} />
      {sources.length > 0 && (
        <div className="max-w-[46rem]">
          <CaseList title="Judgments it found" cases={sources} />
        </div>
      )}
      <CopyButton text={report} label="Copy this assessment" />
    </article>
  );
}

function OutsideTheShelf({ res }: { res: QueryResponse }) {
  return (
    <article className="max-w-[46rem] space-y-5">
      <p className="bg-mark px-5 py-4 text-markink">{res.message}</p>
      <p className="whitespace-pre-wrap text-[18px] leading-[1.55]">{res.answer}</p>
      <UncheckedNote>One model wrote this, and not from the judgments here. Confirm it before you rely on it.</UncheckedNote>
      {res.web_sources && res.web_sources.length > 0 && (
        <section>
          <h3 className="font-semibold">Pages it used from the web</h3>
          <ol className="mt-2 list-decimal space-y-2 pl-6">
            {res.web_sources.map((page) => (
              <li key={page.url}>
                <a href={page.url} target="_blank" rel="noopener noreferrer" className="text-link">
                  {page.title || page.url}
                </a>
                <span className="block break-all text-[15px] text-soft">{page.url}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </article>
  );
}
