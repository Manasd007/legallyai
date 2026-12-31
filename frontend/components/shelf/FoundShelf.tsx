"use client";

import { Fragment } from "react";
import { useOpenJudgment } from "@/components/shelf/Judgment";
import { Volume } from "@/components/shelf/Volume";
import type { Kind } from "@/lib/shelf";

type FoundCase = { name: string; citation: string; kind: Kind; outcome?: string };

const PLATES = ["Allowed", "Dismissed", "In between", "Not recorded"];

export function FoundShelf({ cases }: { cases: FoundCase[] }) {
  const openJudgment = useOpenJudgment();
  const sorted = [...cases].sort((a, b) => a.kind - b.kind);
  return (
    <div className="on-wall shelf-boards flex flex-wrap items-end gap-x-[4px] overflow-hidden px-[clamp(16px,2.4vw,32px)] [--shelf-row:204px]">
      {sorted.map((found, i) => (
        <Fragment key={`${found.citation}${i}`}>
          {found.kind !== sorted[i - 1]?.kind && (
            <span className={`shelf-row-item ${i ? "ml-3" : ""}`}>
              <span className="plate">{PLATES[found.kind]}</span>
            </span>
          )}
          <span className="shelf-row-item dropping" style={{ "--i": i } as React.CSSProperties}>
            <Volume
              name={found.name}
              citation={found.citation}
              kind={found.kind}
              onClick={() => openJudgment(found)}
              className="h-[172px] w-[50px]"
              textClass="text-[15px]"
            />
          </span>
        </Fragment>
      ))}
    </div>
  );
}
