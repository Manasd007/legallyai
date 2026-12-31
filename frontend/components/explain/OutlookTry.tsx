"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";

const MOST = 9;
const NEEDED = 5;
const LEAN = 0.65;

const GROUPS = [
  { label: "Appeal allowed", kind: 0 },
  { label: "Appeal dismissed", kind: 1 },
  { label: "In between", kind: 2 },
] as const;

function outlook([allowed, dismissed, between]: number[]): { title: string; why: string } {
  const total = allowed + dismissed + between;
  const decided = allowed + dismissed;
  if (total < NEEDED) {
    return { title: "No outlook", why: `There are only ${total} similar judgments. It needs at least ${NEEDED}.` };
  }
  if (decided < 3) {
    return { title: "No outlook", why: "Too few of them were clearly allowed or dismissed to show a direction." };
  }
  const share = allowed / decided;
  if (between >= decided || (share < LEAN && share > 1 - LEAN)) {
    return {
      title: "Mixed",
      why:
        between >= decided
          ? "At least as many ended in between as were clearly decided."
          : "Neither side has 65% of the decided appeals.",
    };
  }
  return share >= LEAN
    ? { title: "Leans towards the one appealing", why: `${allowed} of the ${decided} decided appeals were allowed.` }
    : { title: "Leans against the one appealing", why: `${dismissed} of the ${decided} decided appeals were dismissed.` };
}

export function OutlookTry() {
  const [counts, setCounts] = useState([4, 2, 1]);
  const result = outlook(counts);
  const change = (index: number, by: number) =>
    setCounts((was) => was.map((n, i) => (i === index ? Math.min(MOST, Math.max(0, n + by)) : n)));

  return (
    <section className="page-width grid gap-x-[clamp(32px,6vw,110px)] gap-y-10 py-[clamp(56px,8vw,120px)] lg:grid-cols-[1fr_1.35fr]">
      <div>
        <h2 className="text-[clamp(32px,4vw,62px)] leading-[1.03]">When it gives an outlook, and when it won’t.</h2>
        <p className="mt-5">
          Change the number of similar judgments and watch what it says. The rule here is the one the assessment uses for
          past cases.
        </p>
        <p className="mt-4">
          It also stays quiet if you wrote fewer than 12 words, if the answer couldn’t be checked, or if its other two
          signals point the other way. Those are a model trained on past judgments, and the written analysis itself.
        </p>
        <p className="mt-4 text-soft">
          You never see a percentage, because none of the three is reliable enough to give one.
        </p>
      </div>
      <div className="self-start bg-wall text-[#f6ecea]">
        <div aria-live="polite" className="px-[clamp(18px,3vw,36px)] pb-4 pt-7">
          <p className="font-show text-[clamp(28px,3vw,44px)] leading-[1.05]">{result.title}</p>
          <p className="mt-2 text-[#d9c6c3]">{result.why}</p>
        </div>
        <div className="on-wall flex h-[128px] items-end gap-[clamp(10px,2vw,26px)] overflow-hidden border-b-[6px] border-[#7b4b37] px-[clamp(18px,3vw,36px)]">
          {GROUPS.map(({ label, kind }) => (
            <div key={label} aria-hidden className="flex items-end gap-[2px]">
              {Array.from({ length: counts[kind] }, (_, i) => (
                <i
                  key={i}
                  className={`k${kind} dropped block w-[clamp(7px,1.35vw,20px)]`}
                  style={{ height: 98 + ((i * 31) % 14) }}
                />
              ))}
            </div>
          ))}
        </div>
        <div className="on-wall grid sm:grid-cols-3">
          {GROUPS.map(({ label, kind }) => (
            <div key={label} className="flex items-center justify-between gap-2 px-[clamp(18px,2vw,28px)] py-3 sm:flex-col sm:items-start sm:py-5">
              <span className="flex items-center gap-2">
                <i aria-hidden className={`k${kind} swatch`} />
                {label}
              </span>
              <span className="flex items-center">
                <button
                  type="button"
                  aria-label={`One fewer: ${label}`}
                  disabled={counts[kind] === 0}
                  onClick={() => change(kind, -1)}
                  className="grid h-11 w-11 place-items-center bg-white/10 hover:bg-white hover:text-[#1d0f11] disabled:opacity-40"
                >
                  <Minus className="h-5 w-5" aria-hidden />
                </button>
                <output className="w-11 text-center text-[22px] font-semibold tabular-nums">{counts[kind]}</output>
                <button
                  type="button"
                  aria-label={`One more: ${label}`}
                  disabled={counts[kind] === MOST}
                  onClick={() => change(kind, 1)}
                  className="grid h-11 w-11 place-items-center bg-white/10 hover:bg-white hover:text-[#1d0f11] disabled:opacity-40"
                >
                  <Plus className="h-5 w-5" aria-hidden />
                </button>
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
