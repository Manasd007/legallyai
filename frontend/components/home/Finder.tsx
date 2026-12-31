"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOpenJudgment } from "@/components/shelf/Judgment";
import { useWall } from "@/components/shelf/useWall";
import { useWallTag } from "@/components/shelf/WallTag";
import { FIRST_YEAR, LAST_YEAR, findBooks, foldBooks, termsOf, yearNotHeld } from "@/lib/finder";
import { KIND_WORDS, caseTitle, loadShelf, type Book, type Kind } from "@/lib/shelf";

const STEP = 8;

const matching = (n: number) => `${n.toLocaleString("en-IN")} ${n === 1 ? "judgment matches" : "judgments match"}`;

function NothingFound({ terms, others, showAll }: { terms: string[]; others: number; showAll: () => void }) {
  if (others > 0)
    return (
      <>
        <p className="mt-2 max-w-[40rem] text-[#d9c6c3]">{matching(others)} with a different outcome.</p>
        <button type="button" onClick={showAll} className="btn mt-4 bg-white text-[#1d0f11] hover:bg-[#ffd94a] hover:text-[#1d0f11]">
          Show every outcome
        </button>
      </>
    );
  const year = yearNotHeld(terms);
  return (
    <div className="mt-2 max-w-[40rem] space-y-2 text-[#d9c6c3]">
      <p>
        {year && `Nothing here is from ${year}. `}
        The library holds 2,000 Supreme Court judgments from {FIRST_YEAR} to {LAST_YEAR}, not every case. Older and newer
        ones, and High Court cases, aren’t in it.
      </p>
      {!year && <p>If yours is from those years, check the spelling or try just one name.</p>}
    </div>
  );
}

export function Finder() {
  const openJudgment = useOpenJudgment();
  const [words, setWords] = useState("");
  const [kind, setKind] = useState<Kind | null>(null);
  const [limit, setLimit] = useState(STEP);
  const [failed, setFailed] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const count = useRef<HTMLParagraphElement>(null);
  const measure = useCallback(() => {
    const node = canvas.current;
    return {
      width: node?.clientWidth ?? 0,
      height: node?.clientHeight ?? 0,
      row: window.innerWidth <= 1000 ? 42 : 60,
    };
  }, []);
  const wall = useWall(canvas, measure);
  const tag = useWallTag(wall);

  const books = wall?.books;
  const folded = useMemo(() => (books ? foldBooks(books) : []), [books]);
  const terms = useMemo(() => termsOf(words), [words]);
  const looking = terms.length > 0 || kind !== null;
  const hits = useMemo(() => (books ? findBooks(books, folded, terms, kind) : []), [books, folded, terms, kind]);
  const others = useMemo(
    () => (books && kind !== null && !hits.length ? findBooks(books, folded, terms, null).length : 0),
    [books, folded, terms, kind, hits],
  );

  useEffect(() => {
    loadShelf().catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    if (!wall) return;
    wall.painter.highlight(looking ? hits.map((book) => book[1]) : null);
    wall.painter.shade(looking ? 0.68 : 0);
  }, [wall, hits, looking]);

  const show = (book: Book) => openJudgment({ name: book[0], citation: book[1], pages: book[2], kind: book[3] });

  return (
    <section className="on-wall bg-wall text-[#f6ecea]">
      <div className="page-width grid gap-x-16 gap-y-6 pb-8 pt-[clamp(56px,7vw,104px)] lg:grid-cols-[1.1fr_1fr] lg:items-end">
        <div>
          <h2 className="text-[clamp(34px,4.6vw,72px)] leading-[1.02]">Looking for one in particular?</h2>
          <p className="mt-4 max-w-[34rem] text-[#d9c6c3]">
            Type a name or a year and the volumes light up as you go. You can read any of them without signing in.
          </p>
        </div>
        <div>
          <label htmlFor="find" className="font-semibold">
            Name, year or citation
          </label>
          <input
            id="find"
            type="search"
            value={words}
            onChange={(e) => {
              setWords(e.target.value);
              setLimit(STEP);
            }}
            placeholder="Union of India 2021"
            autoComplete="off"
            className="mt-1.5 h-[52px] w-full bg-white px-3.5 text-[18px] text-[#1d0f11] placeholder:text-[#66504f]"
          />
          <div role="group" aria-label="Show only one kind of outcome" className="mt-3 flex flex-wrap gap-x-5">
            {KIND_WORDS.map((word, k) => (
              <button
                key={word}
                type="button"
                aria-pressed={kind === k}
                onClick={() => {
                  setKind(kind === k ? null : (k as Kind));
                  setLimit(STEP);
                }}
                className="flex min-h-[44px] items-center gap-2 text-[16px] underline-offset-[6px] hover:underline aria-pressed:font-semibold aria-pressed:underline aria-pressed:decoration-[#ffd94a] aria-pressed:decoration-2"
              >
                <i aria-hidden className={`k${k} swatch`} />
                {word}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div
        className="relative h-[588px] lg:h-[360px]"
        onPointerMove={(e) => tag.move(e)}
        onPointerLeave={tag.leave}
        onClick={(e) => {
          const area = e.currentTarget.getBoundingClientRect();
          const slot = wall?.painter.at(e.clientX - area.left, e.clientY - area.top);
          if (wall && slot) show(wall.books[slot.book]);
        }}
      >
        <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full" />
        {tag.node}
      </div>
      <div className="page-width pb-[clamp(48px,6vw,88px)] pt-7">
        <div aria-live="polite">
          <p ref={count} tabIndex={-1} className="font-semibold outline-none">
            {failed
              ? "The judgments didn’t load. Refresh the page to try again."
              : !looking
                ? "All 2,000 judgments are on the shelf."
                : !books
                  ? "Loading the judgments."
                  : hits.length
                    ? `${matching(hits.length)}.`
                    : "No judgments match."}
          </p>
          {books && looking && !hits.length && (
            <NothingFound
              terms={terms}
              others={others}
              showAll={() => {
                setKind(null);
                count.current?.focus();
              }}
            />
          )}
        </div>
        {hits.length > 0 && (
          <ul className="mt-3 grid gap-x-12 lg:grid-cols-2">
            {hits.slice(0, limit).map((book) => (
              <li key={book[1]} className="border-t border-white/20">
                <button type="button" onClick={() => show(book)} className="group flex w-full items-start gap-3.5 py-3 text-left">
                  <i aria-hidden className={`k${book[3]} swatch mt-0.5`} />
                  <span className="min-w-0">
                    <span className="block font-print text-[18px] font-semibold leading-snug underline-offset-4 group-hover:underline">
                      {caseTitle(book[0])}
                    </span>
                    <span className="text-[15px] text-[#d9c6c3]">
                      {book[1]}. {KIND_WORDS[book[3]]}. {book[2]} {book[2] === 1 ? "page" : "pages"}.
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {hits.length > limit && (
          <button type="button" onClick={() => setLimit((n) => n + STEP * 3)} className="btn mt-5 bg-white text-[#1d0f11] hover:bg-[#ffd94a] hover:text-[#1d0f11]">
            Show more
          </button>
        )}
      </div>
    </section>
  );
}
