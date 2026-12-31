"use client";

import { useRef } from "react";
import type { Plate } from "@/lib/examples";
import { useSeen } from "@/lib/motion";

const LETTERS = "ABCDEFGH";

export function ReportPage({
  plate,
  cited,
  onCite,
}: {
  plate: Plate;
  cited: string | null;
  onCite: (letter: string) => void;
}) {
  const page = useRef<HTMLDivElement>(null);
  const drawn = useSeen(page, 0.15);
  const rows = plate.lines.split("\n");
  const letterAt = new Map(
    [...LETTERS].map((letter, i) => [Math.round((i * (rows.length - 1)) / (LETTERS.length - 1)), letter]),
  );
  let marks = 0;

  return (
    <div className="report-frame">
      <div ref={page} data-drawn={drawn} className="report-page">
        <div className="mx-auto mb-[1em] flex max-w-[36em] items-baseline justify-between gap-6 max-lg:text-[14px]">
          <span>{plate.running}</span>
          <span>{plate.page}</span>
        </div>
        <p className="mx-auto max-w-full lg:w-[var(--set)]" style={{ "--set": `${plate.width}em` } as React.CSSProperties}>
          {rows.map((raw, i) => {
            const lead = raw[0];
            const shape = lead === "~" ? "centred" : lead === ">" || lead === '"' ? "inset-line" : "";
            const ends = raw.endsWith("|");
            const text = raw.slice(shape ? 1 : 0, ends ? -1 : undefined);
            const letter = letterAt.get(i);
            return (
              <span key={i} className={`printed-line ${shape} ${ends ? "ends" : ""}`}>
                {letter && (
                  <button
                    type="button"
                    aria-label={`Cite page ${plate.page}, part ${letter}`}
                    aria-pressed={cited === letter}
                    onClick={() => onCite(letter)}
                    className={`margin-letter ${plate.marked.includes(letter) ? "marked" : ""}`}
                  >
                    {letter}
                  </button>
                )}
                {text.split(/(\{.+?\})/g).map((part, p) =>
                  part.startsWith("{") ? (
                    <mark key={p} style={{ "--i": marks++ } as React.CSSProperties}>
                      {part.slice(1, -1)}
                    </mark>
                  ) : (
                    part
                  ),
                )}
                {text.endsWith("-") ? "" : " "}
              </span>
            );
          })}
        </p>
      </div>
    </div>
  );
}
