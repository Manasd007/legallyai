"use client";

import { useRef, useState } from "react";
import { useOpenJudgment } from "@/components/shelf/Judgment";
import { useSeen } from "@/lib/motion";

const PAIRS = [
  {
    said: "held that dismissal without compliance with the mandatory procedural provisions of Section 25F of the Industrial Disputes Act is illegal",
    printed: "The termination of the appellant is bad in law for non-compliance with the mandatory provisions of Section 25F of the ID Act",
    place: "725 A",
  },
  {
    said: "the employee is entitled to reinstatement and back wages",
    printed: "therefore he is entitled to back wages and other consequential benefits",
    place: "725 C",
  },
];

export function Matched() {
  const [active, setActive] = useState<number | null>(null);
  const openJudgment = useOpenJudgment();
  const block = useRef<HTMLDivElement>(null);
  const seen = useSeen(block);
  const open = () => openJudgment({ name: "RAJ KUMAR v. DIRECTOR OF EDUCATION & ORS.", citation: "[2016] 1 S.C.R. 697", pages: 30, kind: 0 });

  const phrase = (i: number, text: string) => (
    <span
      onPointerEnter={() => setActive(i)}
      onPointerLeave={() => setActive(null)}
      data-lit={seen && (active === null || active === i)}
      className="matched-line"
    >
      {text}
    </span>
  );

  return (
    <div ref={block} className="paper grid bg-panel lg:grid-cols-2">
      <div className="p-[clamp(20px,3vw,44px)]">
        <h3 className="font-semibold">What the answer said</h3>
        <p className="mt-4 text-[clamp(19px,1.6vw,24px)] leading-[1.5]">
          “The Supreme Court in Raj Kumar v. Director of Education {phrase(0, PAIRS[0].said)} and {phrase(1, PAIRS[1].said)}.”
        </p>
      </div>
      <div className="border-line p-[clamp(20px,3vw,44px)] max-lg:border-t lg:border-l">
        <h3 className="font-semibold">What the judgment says</h3>
        <div className="mt-4 grid gap-5 font-print text-[clamp(19px,1.6vw,24px)] leading-[1.5]">
          {PAIRS.map((pair, i) => (
            <p key={pair.place} className="grid grid-cols-[1fr_auto] gap-5">
              <span>{phrase(i, pair.printed)}</span>
              <span className="whitespace-nowrap">{pair.place}</span>
            </p>
          ))}
        </div>
        <button type="button" onClick={open} className="text-link mt-6">
          Open the page
        </button>
      </div>
    </div>
  );
}
