"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { pullVolumes } from "@/components/home/pulled";
import { useOpenJudgment } from "@/components/shelf/Judgment";
import { ShelfKey } from "@/components/shelf/Key";
import { useWall } from "@/components/shelf/useWall";
import { Volume } from "@/components/shelf/Volume";
import { useWallTag } from "@/components/shelf/WallTag";
import { EXAMPLES } from "@/lib/examples";
import { useSeen, useStill } from "@/lib/motion";
import type { Book } from "@/lib/shelf";

const FILLING = 1700;
const PUTTING_BACK = 260;
const LOOKING = 620;
const SETTLED = 140;

export function TryShelf() {
  const openJudgment = useOpenJudgment();
  const still = useStill();
  const [asked, setAsked] = useState(0);
  const [shown, setShown] = useState<number | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [filled, setFilled] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const found = useRef<HTMLParagraphElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const started = useRef(false);
  const reached = useSeen(panel);

  const measure = useCallback(() => {
    const box = panel.current;
    return {
      width: side.current?.clientWidth ?? 0,
      height: side.current?.clientHeight ?? 0,
      row: window.innerWidth <= 1000 ? 42 : window.innerWidth < 1700 ? 74 : 84,
      blocked: { top: box?.offsetTop ?? 0, width: box?.offsetWidth ?? 0, height: box?.offsetHeight ?? 0 },
    };
  }, []);
  const wall = useWall(canvas, measure, [panel]);
  const tag = useWallTag(wall);
  const painter = wall?.painter;
  const seen = !!wall?.seen;
  const ready = filled && reached;

  const pull = useCallback(
    (index: number, wait: number) => {
      if (!painter) return;
      started.current = true;
      timers.current.forEach(clearTimeout);
      const later = (ms: number, run: () => void) => timers.current.push(setTimeout(run, still ? 0 : ms));
      setLeaving(true);
      later(wait, () => {
        painter.shade(0);
        painter.sweep();
      });
      later(wait + LOOKING, () => {
        painter.shade(0.6);
        setLeaving(false);
        setShown(index);
      });
    },
    [painter, still],
  );

  useEffect(() => {
    if (!seen) return;
    const timer = setTimeout(() => setFilled(true), still ? 0 : FILLING);
    return () => clearTimeout(timer);
  }, [seen, still]);

  useEffect(() => {
    if (!ready) return;
    let timer: ReturnType<typeof setTimeout>;
    const stop = () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", wait);
    };
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        stop();
        if (!started.current) pull(asked, 0);
      }, SETTLED);
    };
    window.addEventListener("scroll", wait, { passive: true });
    wait();
    return stop;
  }, [asked, ready, pull]);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const volumes = useMemo(
    () => (wall && shown !== null ? pullVolumes(wall, EXAMPLES[shown].matches) : []),
    [wall, shown],
  );

  function choose(index: number) {
    setAsked(index);
    if (seen) pull(index, shown === null ? 0 : PUTTING_BACK);
    if (window.innerWidth <= 1000) {
      found.current?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
    }
  }

  const show = (book: Book) => {
    tag.leave();
    openJudgment({ name: book[0], citation: book[1], pages: book[2], kind: book[3] });
  };

  const bookUnder = (e: PointerEvent<HTMLElement>) => {
    const citation = (e.target as HTMLElement).closest<HTMLElement>("[data-citation]")?.dataset.citation;
    return volumes.find((v) => v.book[1] === citation)?.book;
  };

  return (
    <section className="try-shelf shelf-boards relative">
      <div ref={panel} className="try-panel relative z-[2] bg-panel">
        <h2 className="text-[clamp(34px,3.6vw,60px)] leading-[1.02]">Try one of these first.</h2>
        <p className="mt-3 text-soft">
          Pick one and the similar judgments come off the shelf. You don’t have to sign in.
        </p>
        <div className="questions mt-5 grid">
          {EXAMPLES.map((example, i) => (
            <button key={example.question} type="button" aria-pressed={asked === i} onClick={() => choose(i)}>
              {example.question}
            </button>
          ))}
        </div>
        <p ref={found} aria-live="polite" className="mt-5 scroll-mt-4 lg:min-h-[4.4em]">
          <b className="font-semibold">{EXAMPLES[asked].found}</b> {EXAMPLES[asked].tally}
        </p>
        <p className="mt-5 text-[15px] text-soft">Each book is one judgment. Its colour is how the appeal ended.</p>
        <ShelfKey className="mt-2 text-soft" />
      </div>
      <div
        ref={side}
        role="group"
        aria-label="The similar judgments, pulled off a shelf of 2,000"
        onPointerMove={(e) => tag.move(e, bookUnder(e))}
        onPointerLeave={tag.leave}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("button") || !wall) return;
          const area = e.currentTarget.getBoundingClientRect();
          const slot = wall.painter.at(e.clientX - area.left, e.clientY - area.top);
          if (slot) show(wall.books[slot.book]);
        }}
        className="on-wall absolute inset-0 overflow-hidden"
      >
        <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full" />
        {volumes.map(({ book, style }) => (
          <Volume
            key={`${shown}${book[1]}`}
            name={book[0]}
            citation={book[1]}
            kind={book[3]}
            data-citation={book[1]}
            onClick={() => show(book)}
            className={leaving ? "putting-back" : "pulled"}
            textClass="text-[12.5px] lg:text-[14.5px] 2xl:text-[17px]"
            style={{ position: "absolute", ...style }}
          />
        ))}
        {tag.node}
      </div>
    </section>
  );
}
