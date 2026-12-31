"use client";

import { UncheckedNote } from "@/components/AnswerCheck";
import { useOpenJudgment } from "@/components/shelf/Judgment";

const CITATION = /\[\d{4}\]\s*\d+\s*S\.\s*C\.\s*R\.\s*\d+/;

function bold(text: string) {
  return text.split(/\*\*([^*]+)\*\*/g).map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    ),
  );
}

type Block = { kind: "heading" | "text"; text: string } | { kind: "list"; items: string[] };

function blocksOf(source: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const heading = line.match(/^(?:#{1,4}\s+(.+)|\*\*([^*]+)\*\*:?$)/);
    const bullet = line.match(/^[*\-•]\s+(.+)/);
    const last = blocks.at(-1);
    if (heading) blocks.push({ kind: "heading", text: heading[1] || heading[2] });
    else if (bullet && last?.kind === "list") last.items.push(bullet[1]);
    else if (bullet) blocks.push({ kind: "list", items: [bullet[1]] });
    else blocks.push({ kind: "text", text: line });
  }
  return blocks;
}

function Citation({ text }: { text: string }) {
  const openJudgment = useOpenJudgment();
  const citation = text.match(CITATION)?.[0];
  if (!citation) return text;
  const name = text.replace(CITATION, "").replace(/[\s,.;:()-]+$/, "").trim();
  return (
    <button type="button" onClick={() => openJudgment({ name: name || citation, citation })} className="text-link text-left">
      {text}
    </button>
  );
}

export function VoiceSummary({
  content,
  citations,
  transcript = false,
  onFullAssessment,
}: {
  content: string;
  citations: string[];
  transcript?: boolean;
  onFullAssessment?: () => void;
}) {
  return (
    <div className="max-w-[46rem] space-y-6">
      <div className="space-y-3 text-[18px] leading-[1.55]">
        <h2 className="text-[30px] leading-tight">What was said on the call</h2>
        {transcript && <p className="text-soft">The summary couldn’t be written, so this is the conversation itself.</p>}
        {blocksOf(content).map((block, i) =>
          block.kind === "heading" ? (
            <h3 key={i} className="pt-2 font-semibold">
              {block.text}
            </h3>
          ) : block.kind === "list" ? (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {block.items.map((item) => (
                <li key={item}>{bold(item)}</li>
              ))}
            </ul>
          ) : (
            <p key={i}>{bold(block.text)}</p>
          ),
        )}
      </div>
      <UncheckedNote>A second model doesn’t review voice calls. Open the judgments mentioned before you rely on this.</UncheckedNote>
      {citations.length > 0 && (
        <div>
          <h3 className="font-semibold">Judgments mentioned</h3>
          <ul className="mt-2 space-y-1.5 font-print text-[17px]">
            {citations.map((text) => (
              <li key={text}>
                <Citation text={text} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {onFullAssessment && (
        <div className="bg-field px-6 py-5">
          <p>
            This was a conversation, so there is no outlook yet. A case assessment uses the same facts and shows how
            similar appeals ended.
          </p>
          <button type="button" onClick={onFullAssessment} className="btn mt-4">
            Run a case assessment
          </button>
        </div>
      )}
    </div>
  );
}
