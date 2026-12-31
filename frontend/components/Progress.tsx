"use client";

import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { WallStrip } from "@/components/shelf/WallStrip";

type Stage = { label: string; ms: number };

export const STAGES = {
  assess: [
    { label: "Reading what you wrote", ms: 1400 },
    { label: "Searching 88,988 passages", ms: 4200 },
    { label: "Putting the closest judgments in order", ms: 4200 },
    { label: "Counting how they ended", ms: 2600 },
    { label: "Writing the analysis", ms: 6000 },
    { label: "Comparing it with the passages it cites", ms: 0 },
  ],
  document: [
    { label: "Opening the document", ms: 1800 },
    { label: "Reading the text", ms: 5000 },
    { label: "Finding the names, dates and amounts", ms: 6000 },
    { label: "Writing it up", ms: 0 },
  ],
  research: [
    { label: "Reading your question", ms: 1200 },
    { label: "Searching the judgments", ms: 3800 },
    { label: "Writing an answer", ms: 5000 },
    { label: "Comparing it with the passages it cites", ms: 0 },
  ],
  statutes: [
    { label: "Reading what you wrote", ms: 1200 },
    { label: "Looking for the Acts that apply", ms: 3800 },
    { label: "Matching sections to the facts", ms: 4200 },
    { label: "Finding judgments that use them", ms: 0 },
  ],
} satisfies Record<string, Stage[]>;

const SLOW_AFTER = 25;

export function Progress({ stages }: { stages: Stage[] }) {
  const [step, setStep] = useState(0);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const tick = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    const wait = stages[step]?.ms;
    if (!wait || step >= stages.length - 1) return;
    const timer = setTimeout(() => setStep((s) => s + 1), wait);
    return () => clearTimeout(timer);
  }, [step, stages]);

  return (
    <div className="bg-wall text-[#f6ecea]">
      <WallStrip start={1000} />
      <div className="flex items-start justify-between gap-6 px-[clamp(16px,2.4vw,32px)] py-5">
        <ol role="status" aria-live="polite" className="grid gap-1.5">
          {stages.slice(0, step + 1).map((stage, i) => (
            <li key={stage.label} className={`stage flex items-center gap-2.5 ${i === step ? "font-semibold" : "text-[#d9c6c3]"}`}>
              <span className="grid h-5 w-5 place-items-center">
                {i < step ? <Check className="h-4 w-4" strokeWidth={2.4} aria-hidden /> : <i aria-hidden className="k0 swatch !h-4 !w-[7px]" />}
              </span>
              {stage.label}
            </li>
          ))}
          {seconds >= SLOW_AFTER && (
            <li className="mt-1.5 max-w-[34rem]">Still working. This can take up to two minutes when the service is busy.</li>
          )}
        </ol>
        <span aria-hidden className="tabular-nums text-[#d9c6c3]">
          {seconds} s
        </span>
      </div>
    </div>
  );
}
