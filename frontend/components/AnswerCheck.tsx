import { CircleAlert, CircleCheck, CircleHelp } from "lucide-react";

export type CheckStatus = "verified" | "caution" | "unverified";

const RESULTS = {
  verified: {
    icon: CircleCheck,
    label: "Checked",
    says: "A second model compared this with the passages it cites and found it supported. It can still be wrong, so read them.",
  },
  caution: {
    icon: CircleAlert,
    label: "Partly checked",
    says: "Some statements couldn’t be matched to the judgments cited. Look at those first.",
  },
  unverified: {
    icon: CircleHelp,
    label: "Not checked",
    says: "This couldn’t be compared with the judgments it cites.",
  },
};

const NONE_CITED = {
  verified:
    "A second model compared this with the judgments the search found, and it held up. It can still be wrong, so read them.",
  caution: "Some statements couldn’t be matched to the judgments the search found. Look at those first.",
  unverified: "This couldn’t be compared with the judgments the search found.",
};

export function CheckNote({ status, noneCited = false }: { status?: CheckStatus; noneCited?: boolean }) {
  if (!status) return null;
  const { icon: Icon, label, says } = RESULTS[status] ?? RESULTS.unverified;
  const note = noneCited ? (NONE_CITED[status] ?? NONE_CITED.unverified) : says;
  return (
    <p className="flex gap-2.5 text-[15px] leading-snug text-soft">
      <Icon className="h-5 w-5 shrink-0 text-ink" strokeWidth={2} aria-hidden />
      <span>
        <b className="font-semibold text-ink">{label}.</b> {note}
      </span>
    </p>
  );
}

export function UncheckedNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex max-w-[44rem] gap-2.5 text-[15px] leading-snug text-soft">
      <CircleHelp className="h-5 w-5 shrink-0 text-ink" strokeWidth={2} aria-hidden />
      <span>
        <b className="font-semibold text-ink">Not checked.</b> {children}
      </span>
    </p>
  );
}

export function FlaggedList({ flagged }: { flagged?: string[] }) {
  if (!flagged?.length) return null;
  return (
    <div className="bg-mark px-5 py-4 text-markink">
      <h3 className="font-semibold">
        {flagged.length === 1 ? "One statement to look at yourself" : `${flagged.length} statements to look at yourself`}
      </h3>
      <ul className="mt-2 grid list-disc gap-1.5 pl-5">
        {flagged.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
    </div>
  );
}

export function SourcesOnlyNotice({ notice, onRetry }: { notice: string; onRetry?: () => void }) {
  return (
    <div className="bg-field px-6 py-5">
      <h3 className="font-show text-[26px] leading-tight">The answer was held back</h3>
      <p className="mt-2 max-w-[44rem]">{notice}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn mt-4">
          Try again
        </button>
      )}
    </div>
  );
}
