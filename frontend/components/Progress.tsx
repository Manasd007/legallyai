"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";

export type Stage = { label: string; ms: number };

export const STAGES = {
  assess: [
    { label: "Reading the facts", ms: 1400 },
    { label: "Searching 88,988 passages of Supreme Court judgments", ms: 4200 },
    { label: "Ranking comparable judgments", ms: 4200 },
    { label: "Weighing precedent and the outcome model", ms: 2600 },
    { label: "Drafting the analysis", ms: 6000 },
    { label: "Verifying every statement against its sources", ms: 0 },
  ],
  document: [
    { label: "Reading the document", ms: 1800 },
    { label: "Extracting the text", ms: 5000 },
    { label: "Identifying parties, dates and obligations", ms: 6000 },
    { label: "Preparing the review", ms: 0 },
  ],
  research: [
    { label: "Understanding the question", ms: 1200 },
    { label: "Searching Supreme Court judgments", ms: 3800 },
    { label: "Drafting a cited answer", ms: 5000 },
    { label: "Verifying the citations", ms: 0 },
  ],
  statutes: [
    { label: "Reading the facts", ms: 1200 },
    { label: "Identifying the governing Acts", ms: 3800 },
    { label: "Matching sections to the facts", ms: 4200 },
    { label: "Finding judgments that apply them", ms: 0 },
  ],
} satisfies Record<string, Stage[]>;

export function ShimmerText({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <span className={`shimmer-text ${className}`}>{children}</span>;
}

export function AgentProgress({ stages, className = "" }: { stages: Stage[]; className?: string }) {
  const [step, setStep] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const tick = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    const ms = stages[step]?.ms ?? 0;
    if (!ms || step >= stages.length - 1) return;
    const t = setTimeout(() => setStep((s) => s + 1), ms);
    return () => clearTimeout(t);
  }, [step, stages]);

  return (
    <div className={`py-2 ${className}`} role="status" aria-live="polite">
      <ol className="relative space-y-3">
        <AnimatePresence initial={false}>
          {stages.slice(0, step + 1).map((s, i) => {
            const live = i === step;
            return (
              <motion.li
                key={s.label}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="relative flex items-center gap-3 text-sm"
              >
                <span className="grid h-4 w-4 shrink-0 place-items-center">
                  {live ? (
                    <span className="h-3 w-3 rounded-full border-[1.5px] border-ink/40" />
                  ) : (
                    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 text-ink/30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M3.5 8.5l3 3 6-7" />
                    </svg>
                  )}
                </span>
                {live ? (
                  <ShimmerText className="font-medium">{s.label}</ShimmerText>
                ) : (
                  <span className="text-ink/35">{s.label}</span>
                )}
                {live && (
                  <span className="ml-auto pl-3 text-xs tabular-nums text-ink/35">{elapsed}s</span>
                )}
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ol>
    </div>
  );
}

export function ResultSkeleton() {
  return (
    <div className="mt-6 space-y-3 opacity-70" aria-hidden>
      <div className="skeleton h-4 w-1/3" />
      <div className="skeleton h-3 w-11/12" />
      <div className="skeleton h-3 w-4/5" />
      <div className="skeleton h-3 w-2/3" />
    </div>
  );
}
