"use client";

import { X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { postJson } from "@/components/api";
import { CopyButton } from "@/components/CopyButton";
import { ReportPage } from "@/components/shelf/ReportPage";
import { EXAMPLES, type Plate } from "@/lib/examples";
import { useStill } from "@/lib/motion";
import { readable } from "@/lib/passage";
import { KIND_WORDS, caseTitle, kindOf, type Kind } from "@/lib/shelf";
import { plainly } from "@/lib/errors";

type JudgmentRef = {
  name: string;
  citation?: string;
  kind?: Kind;
  outcome?: string;
  pages?: number;
  highlightId?: string;
  cited?: boolean;
};

type Passage = { text: string; role: string; cited: boolean };
type FullCase = {
  case_name: string;
  citation: string;
  court: string;
  year: number | null;
  outcome: string;
  n_chunks: number;
  chunks: Passage[];
};

const OpenJudgment = createContext<(judgment: JudgmentRef) => void>(() => undefined);

export function useOpenJudgment() {
  return useContext(OpenJudgment);
}

const PLATES = new Map<string, Plate>(EXAMPLES.map((example) => [example.plate.citation, example.plate]));
const CLOSE_MS = 230;
const SWIPE = 90;

export function JudgmentProvider({ children }: { children: React.ReactNode }) {
  const [judgment, setJudgment] = useState<JudgmentRef | null>(null);
  const clear = useCallback(() => setJudgment(null), []);
  return (
    <OpenJudgment.Provider value={setJudgment}>
      {children}
      {judgment && (
        <JudgmentBook key={`${judgment.citation}${judgment.highlightId}`} judgment={judgment} onClosed={clear} />
      )}
    </OpenJudgment.Provider>
  );
}

function JudgmentBook({ judgment, onClosed }: { judgment: JudgmentRef; onClosed: () => void }) {
  const still = useStill();
  const dialog = useRef<HTMLDialogElement>(null);
  const grab = useRef<number | null>(null);
  const [closing, setClosing] = useState(false);
  const plate = judgment.highlightId ? undefined : PLATES.get(judgment.citation ?? "");
  const [whole, setWhole] = useState(!plate);
  const kind = judgment.kind ?? kindOf(judgment.outcome);
  const title = caseTitle(judgment.name);

  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(() => dialog.current?.close(), still ? 0 : CLOSE_MS);
    return () => clearTimeout(timer);
  }, [closing, still]);

  const close = () => setClosing(true);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="judgment-title"
      data-closing={closing}
      className={`book k${kind}`}
      onClose={(e) => !e.currentTarget.open && onClosed()}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => e.target === dialog.current && close()}
    >
      <div className="flex h-full flex-col">
        <div
          className="book-bar"
          onPointerDown={(e) => {
            grab.current = e.pointerType === "touch" ? e.clientX : null;
          }}
          onPointerUp={(e) => {
            if (grab.current !== null && e.clientX - grab.current > SWIPE) close();
            grab.current = null;
          }}
        >
          <div className="min-w-0 flex-1">
            <h2 id="judgment-title" className="font-print text-[19px] font-semibold leading-tight tracking-normal">
              {title}
            </h2>
            <p className="mt-0.5 text-[15px] leading-snug">
              {[
                judgment.citation,
                judgment.kind !== undefined || judgment.outcome ? KIND_WORDS[kind] : "",
                judgment.pages ? `${judgment.pages} ${judgment.pages === 1 ? "page" : "pages"}` : "",
              ]
                .filter(Boolean)
                .join(". ")}
            </p>
          </div>
          <button type="button" onClick={close} aria-label="Close the judgment" className="grid h-11 w-11 shrink-0 place-items-center hover:bg-black/15">
            <X className="h-6 w-6" strokeWidth={1.75} aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {plate && !whole ? (
            <MarkedPage plate={plate} onReadAll={() => setWhole(true)} />
          ) : (
            <WholeJudgment judgment={judgment} />
          )}
        </div>
      </div>
      <div aria-hidden className="book-cover">
        <span>{title}</span>
      </div>
    </dialog>
  );
}

export function MarkedPage({ plate, onReadAll }: { plate: Plate; onReadAll?: () => void }) {
  const [cited, setCited] = useState<string | null>(null);
  const reference = `${plate.citation} at ${plate.page}${cited ? ` ${cited}` : ""}`;
  return (
    <>
      <p className="border-b border-line px-6 py-4">{plate.about}</p>
      <ReportPage plate={plate} cited={cited} onCite={setCited} />
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line px-6 py-4">
        <p className="text-[15px] text-soft" aria-live="polite">
          {cited ? (
            <span className="font-print text-[17px] font-semibold text-ink">{reference}</span>
          ) : (
            "Press a letter in the margin to cite that part of the page."
          )}
        </p>
        <div className="flex flex-wrap gap-3">
          {cited && <CopyButton text={reference} label="Copy citation" />}
          {onReadAll && (
            <button type="button" onClick={onReadAll} className="btn">
              Read the whole judgment
            </button>
          )}
        </div>
      </div>
    </>
  );
}

function WholeJudgment({ judgment }: { judgment: JudgmentRef }) {
  const [full, setFull] = useState<FullCase | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const relied = useRef<HTMLDivElement>(null);
  const { citation, name, highlightId } = judgment;

  useEffect(() => {
    let current = true;
    postJson<FullCase>("/api/case", {
      citation: citation || "",
      case_name: name || "",
      highlight_id: highlightId || "",
    })
      .then((data) => current && setFull(data))
      .catch((e) => current && setError(plainly(e, "The judgment couldn’t be opened.")));
    return () => {
      current = false;
    };
  }, [citation, name, highlightId, attempt]);

  useEffect(() => {
    if (full) relied.current?.scrollIntoView({ block: "center" });
  }, [full]);

  const passages = useMemo(
    () => full?.chunks.map((chunk) => ({ ...chunk, paragraphs: readable(chunk.text) })) ?? [],
    [full],
  );

  if (error) {
    return (
      <div role="alert" className="grid justify-items-start gap-4 p-6">
        <p>{error}</p>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setError(null);
            setAttempt((n) => n + 1);
          }}
        >
          Try again
        </button>
      </div>
    );
  }

  if (!full) {
    return (
      <div role="status" className="p-6">
        <p className="font-semibold">Fetching the judgment</p>
        <div aria-hidden className="setting mt-5 max-w-[38rem]">
          {Array.from({ length: 12 }, (_, i) => (
            <i key={i} style={{ "--i": i, width: i === 11 ? "46%" : "100%" } as React.CSSProperties} />
          ))}
        </div>
      </div>
    );
  }

  const hasMark = passages.some((p) => p.cited);
  return (
    <div className="mx-auto max-w-[44rem] px-6 py-6">
      <p className="border-b border-line pb-4 text-[15px] text-soft">
        {[full.court, full.year].filter(Boolean).join(", ")}. The text was read by computer from the printed report, so
        some letters may be wrong.
        {hasMark && (judgment.cited ? " The marked passage is the one the answer relied on." : " The marked passage is the one the search matched.")}
      </p>
      <div className="mt-6 font-print text-[18px] leading-[1.6]">
        {passages.map((passage, i) => {
          const heading = passage.role && passage.role !== "Body" && passage.role !== passages[i - 1]?.role;
          return (
            <div
              key={i}
              ref={passage.cited ? relied : undefined}
              className={passage.cited ? "-mx-3 my-5 scroll-mt-6 bg-mark px-3 py-3 text-markink" : "passage"}
            >
              {(passage.cited || heading) && (
                <p className="mb-1 font-sans text-[15px] font-semibold">
                  {passage.cited ? (judgment.cited ? "The passage the answer relied on" : "The passage the search matched") : passage.role}
                </p>
              )}
              {passage.paragraphs.map((text, p) => (
                <p key={p} className="mb-3">
                  {text}
                </p>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
