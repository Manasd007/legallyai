"use client";

export type CheckStatus = "verified" | "caution" | "unverified";

const CHIP: Record<CheckStatus, { label: string; title: string; cls: string }> = {
  verified: {
    label: "Verified",
    title:
      "An independent review compared this answer with its cited judgments and found it supported. Review the authorities before relying on it.",
    cls: "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  caution: {
    label: "Partially verified",
    title: "Some statements could not be matched to the cited judgments. Review the flagged points and authorities before relying on them.",
    cls: "border-gold-500/60 bg-gold-400/15 text-gold-700",
  },
  unverified: {
    label: "Unverified",
    title: "This answer could not be verified against its cited judgments.",
    cls: "border-ink/25 bg-ink/5 text-ink/60",
  },
};

export function CheckChip({ status }: { status?: CheckStatus }) {
  if (!status) return null;
  const c = CHIP[status];
  return (
    <span
      title={c.title}
      className={`inline-flex items-center rounded-full border-2 px-2 py-0.5 font-mono text-[11px] font-medium ${c.cls}`}
    >
      {c.label}
    </span>
  );
}

export function FlaggedList({ flagged }: { flagged?: string[] }) {
  if (!flagged || flagged.length === 0) return null;
  return (
    <details className="mt-3 rounded-lg bg-gold-400/[0.07] px-3 py-2 text-xs text-ink/75">
      <summary className="cursor-pointer font-semibold text-gold-700">
        Unverified statements ({flagged.length})
      </summary>
      <ul className="mt-2 list-disc space-y-1 pl-4 leading-relaxed">
        {flagged.map((f, i) => (
          <li key={i}>{f}</li>
        ))}
      </ul>
    </details>
  );
}

export function SourcesOnlyNotice({ notice, onRetry }: { notice: string; onRetry?: () => void }) {
  return (
    <div className="rounded-lg bg-gold-400/[0.08] px-4 py-3">
      <div className="text-xs font-medium text-gold-700">
        Sources only
      </div>
      <p className="mt-1.5 text-sm leading-relaxed text-ink/80">{notice}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 inline-flex cursor-pointer items-center rounded-md bg-brand px-3.5 py-1.5 text-xs font-medium text-onbrand transition-colors hover:bg-brand/85"
        >
          Retry verification
        </button>
      )}
    </div>
  );
}
