import { FileText } from "lucide-react";
import type { ReactNode } from "react";
import { CheckNote, FlaggedList, SourcesOnlyNotice, UncheckedNote, type CheckStatus } from "@/components/AnswerCheck";
import { FoundCases, citesNone, type CaseLike } from "@/components/CitedCase";

export function Turn({ children }: { children: ReactNode }) {
  return (
    <div data-turn className="scroll-mt-24">
      {children}
    </div>
  );
}

export function Asked({
  text,
  fileName,
  facts,
  children,
}: {
  text: string;
  fileName?: string;
  facts?: string;
  children?: ReactNode;
}) {
  return (
    <div className="border-t-2 border-ink pt-4">
      {fileName && (
        <p className="flex items-center gap-2 font-semibold">
          <FileText className="h-5 w-5 shrink-0" strokeWidth={1.8} aria-hidden />
          <span className="min-w-0 truncate">{fileName}</span>
        </p>
      )}
      {text && (
        <p className="max-w-[46rem] whitespace-pre-wrap font-print text-[clamp(20px,1.7vw,25px)] leading-[1.38]">{text}</p>
      )}
      {facts && (
        <div className="mt-3 max-w-[46rem]">
          <h3 className="font-sans text-[15px] font-semibold tracking-normal">The facts being assessed</h3>
          <p className="mt-1 whitespace-pre-wrap text-[17px] text-soft">{facts}</p>
        </div>
      )}
      {children}
    </div>
  );
}

export function Failed({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <div className="max-w-[46rem]">
      <p role="alert" className="font-semibold text-alert">
        {children}
      </p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn mt-4">
          Try again
        </button>
      )}
    </div>
  );
}

export type Basis = "general" | "document";

export type Answer = {
  content: string;
  cases?: CaseLike[];
  weak?: boolean;
  caution?: boolean;
  status?: CheckStatus;
  flagged?: string[];
  sourcesOnly?: boolean;
  basis?: Basis;
};

export const UNCHECKED = {
  general:
    "This is a general explanation written by the model. It isn’t based on judgments from the library, so confirm it before you rely on it.",
  document: "This was read from your document by one model. Compare it with the paper itself.",
};

const unstarred = (text: string) => text.replace(/(\*{1,2})(?=\S)([^*\n]+?)\1/g, "$2");

export function basisOf(mode?: string): Basis | undefined {
  return mode === "general" ? "general" : undefined;
}

export function Reply({ content, cases = [], weak, caution, status, flagged, sourcesOnly, basis, onRetry }: Answer & { onRetry?: () => void }) {
  return (
    <div className="grid gap-x-[clamp(28px,4vw,64px)] gap-y-8 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-5">
        {sourcesOnly ? (
          <SourcesOnlyNotice notice={content} onRetry={onRetry} />
        ) : (
          <>
            <p className="max-w-[44rem] whitespace-pre-wrap text-[18px] leading-[1.55]">{unstarred(content)}</p>
            <div className="max-w-[44rem] space-y-2">
              {status ? (
                <CheckNote status={status} noneCited={citesNone(cases)} />
              ) : (
                caution && <p className="text-[15px] text-soft">Read the judgments listed here before you rely on this.</p>
              )}
              {basis && <UncheckedNote>{UNCHECKED[basis]}</UncheckedNote>}
              {weak && (
                <p className="text-[15px] text-soft">Few judgments in the library come close to this question.</p>
              )}
            </div>
            {status === "caution" && (
              <div className="max-w-[44rem]">
                <FlaggedList flagged={flagged} />
              </div>
            )}
          </>
        )}
      </div>
      {cases.length > 0 && <FoundCases cases={cases} withheld={sourcesOnly} />}
    </div>
  );
}
