import { FoundShelf } from "@/components/shelf/FoundShelf";
import { baseRateSentence, countsSentence, headline, meaning } from "@/components/assess/standing";
import type { PartyRole, Standing } from "@/components/assess/types";
import { kindOfBucket } from "@/lib/shelf";

export function Outlook({ st, onRerunAs }: { st: Standing; onRerunAs?: (role: PartyRole) => void }) {
  const answering = st.party_role === "respondent";
  const base = baseRateSentence(st);
  const leaning = meaning(st);

  return (
    <div>
      <h2 className="max-w-[17em] text-[clamp(32px,4.2vw,60px)] leading-[1.02]">{headline(st)}</h2>
      <p className="mt-3 max-w-[46rem] text-[18px]">
        {countsSentence(st)} {leaning}
      </p>

      {st.cases.length > 0 && (
        <div className="mt-6">
          <FoundShelf
            cases={st.cases.map((found) => ({
              name: found.case_name,
              citation: found.citation,
              outcome: found.outcome,
              kind: kindOfBucket(found.bucket),
            }))}
          />
        </div>
      )}

      <div className="mt-6 grid gap-x-[clamp(28px,4vw,64px)] gap-y-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="max-w-[44rem] space-y-4">
          {st.lean === "unclear" && st.abstain_reasons.length > 0 && (
            <div>
              <h3 className="font-semibold">Why there is no outlook</h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                {st.abstain_reasons.map((reason) => (
                  <li key={reason.code}>{reason.text}</li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-soft">
            This shows how similar cases ended. It doesn’t predict yours, and it hasn’t been tested on facts written by
            people who aren’t lawyers. {base}
          </p>
        </div>
        {!st.legacy && (
          <div>
            <p>
              {st.assumed_role
                ? "You didn’t say which side you are on, so this is read as if you are the one appealing."
                : answering
                  ? "This is read for the side answering the case."
                  : "This is read for the side bringing the case."}
            </p>
            {onRerunAs && (
              <button type="button" onClick={() => onRerunAs(answering ? "filer" : "respondent")} className="btn-plain mt-3">
                {answering ? "Read it for the side bringing the case" : "Read it for the side answering the case"}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
