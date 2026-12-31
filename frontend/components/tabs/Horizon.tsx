"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useOpenJudgment } from "@/components/shelf/Judgment";
import { useWallTag } from "@/components/shelf/WallTag";
import { useNearby, type Nearby } from "@/components/tabs/useNearby";
import { Arc } from "@/lib/arc";
import { useStill } from "@/lib/motion";
import { KIND_WORDS, plainTitle, loadShelf, yearOf, type Book } from "@/lib/shelf";

const LEVEL = 50;
const LABEL = 320;

type Scene = { painter: Arc; books: Book[]; width: number };
type Label = { book: Book; x: number; top: number; wide: number; left: boolean };

const SAYS: Record<Nearby["state"], string> = {
  waiting: "Every line is one of 2,000 Supreme Court judgments, 2015 to 2024. Start writing and the closest ones rise.",
  looking: "Looking for the closest judgments.",
  found: "A quick first look. The higher a line reaches, the closer the match. Press a name to read the judgment.",
  nothing: "Nothing close enough to show. Keep writing, or go ahead: the full search looks harder.",
  off: "Every line is one of 2,000 Supreme Court judgments, 2015 to 2024.",
};

function arrange({ painter, books, width }: Scene, citations: string[]): Label[] {
  const room = Math.max(1, Math.floor((painter.ceiling - 24) / LEVEL));
  const labels: Label[] = [];
  for (const citation of citations.slice(0, room)) {
    const spot = painter.spot(citation);
    if (!spot) continue;
    const { x } = spot;
    const roomLeft = Math.min(LABEL, x - 10);
    const roomRight = Math.min(LABEL, width - x - 10);
    const crossed = (from: number, to: number) => labels.filter((l) => l.x > from && l.x < to).length;
    const left = roomLeft === roomRight ? crossed(x - LABEL, x) < crossed(x, x + LABEL) : roomLeft > roomRight;
    labels.push({ book: books[spot.book], x, top: 8 + labels.length * LEVEL, wide: left ? roomLeft : roomRight, left });
  }
  return labels;
}

export function Horizon({ text }: { text: string }) {
  const still = useStill();
  const openJudgment = useOpenJudgment();
  const area = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const { citations, state } = useNearby(scene ? text : "");
  const tag = useWallTag(scene);
  const labels = useMemo(() => (scene ? arrange(scene, citations) : []), [scene, citations]);

  useEffect(() => {
    const box = area.current;
    const node = canvas.current;
    if (!box || !node) return;
    let painter: Arc | null = null;
    let books: Book[] = [];
    let gone = false;
    const paint = () => painter?.paint(document.documentElement.classList.contains("dark"));
    const resized = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = box;
      if (!painter || !width || !height) return;
      painter.resize(width, height);
      setScene({ painter, books, width });
    });
    const themed = new MutationObserver(paint);
    Promise.all([loadShelf(), document.fonts.ready])
      .then(([shelf]) => {
        if (gone) return;
        books = shelf;
        painter = new Arc(node, books, still);
        paint();
        resized.observe(box);
        themed.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      })
      .catch(() => undefined);
    return () => {
      gone = true;
      resized.disconnect();
      themed.disconnect();
      painter?.destroy();
    };
  }, [still]);

  useEffect(() => {
    if (!scene) return;
    const tops = new Map<number, number>();
    for (const label of labels) tops.set(scene.books.indexOf(label.book), label.top);
    scene.painter.raise(tops);
  }, [scene, labels]);

  const open = ([name, citation, pages, kind]: Book) => {
    tag.leave();
    openJudgment({ name, citation, pages, kind });
  };

  return (
    <section aria-label="Closest judgments" className="horizon">
      <div
        ref={area}
        className="relative min-h-[300px] flex-1"
        onPointerMove={(e) => (e.target === canvas.current ? tag.move(e) : tag.leave())}
        onPointerLeave={tag.leave}
        onClick={(e) => {
          if (e.target !== canvas.current || !scene) return;
          const box = e.currentTarget.getBoundingClientRect();
          const line = scene.painter.at(e.clientX - box.left, e.clientY - box.top);
          if (line) open(scene.books[line.book]);
        }}
      >
        <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full" />
        <ul>
          {labels.map(({ book, x, top, wide, left }) => (
            <li
              key={book[1]}
              className="nearby"
              data-left={left}
              style={{ top, width: wide, left: left ? x - wide : x }}
            >
              <button type="button" onClick={() => open(book)}>
                <span className="block truncate font-print text-[17px] font-semibold leading-tight">{plainTitle(book[0])}</span>
                <span className="block truncate text-[14px] leading-tight text-soft">
                  {yearOf(book[1])}. {KIND_WORDS[book[3]]}.
                </span>
              </button>
            </li>
          ))}
        </ul>
        {tag.node}
      </div>
      <p role="status" className="page-width pb-5 pt-1 text-center text-[15px] text-soft">
        {SAYS[state]}
      </p>
    </section>
  );
}
