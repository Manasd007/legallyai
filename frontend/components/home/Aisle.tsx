"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { useOpenJudgment } from "@/components/shelf/Judgment";
import { useWallTag } from "@/components/shelf/WallTag";
import { Aisle as Scene, type AisleYear } from "@/lib/aisle";
import { SPINES } from "@/lib/examples";
import { useStill } from "@/lib/motion";
import { KIND_WORDS, loadShelf, type Book } from "@/lib/shelf";

type Props = { words: RefObject<HTMLElement | null>; ripple: RefObject<() => void> };

const colour = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim().split(" ").map((v) => Number(v) / 255);

export function Aisle({ words, ripple }: Props) {
  const still = useStill();
  const openJudgment = useOpenJudgment();
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sign = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<{ painter: Scene; books: Book[] } | null>(null);
  const [year, setYear] = useState<AisleYear | null>(null);
  const [walking, setWalking] = useState(false);
  const tag = useWallTag(scene);

  useEffect(() => {
    const node = canvas.current;
    const area = stage.current;
    const walk = area?.parentElement;
    if (!node || !area || !walk) return;
    const flatten = () => {
      walk.dataset.flat = "";
    };
    const gl = node.getContext("webgl2", { alpha: false, antialias: true });
    if (!gl) {
      flatten();
      return;
    }
    let painter: Scene | null = null;
    let gone = false;

    const follow = () => {
      if (!painter) return;
      const box = area.getBoundingClientRect();
      const tall = area.clientHeight;
      const past = -walk.getBoundingClientRect().top;
      const room = walk.offsetHeight - tall;
      const stepped = room > 0 ? Math.min(1, Math.max(0, past / (tall * 0.75))) : 0;
      const text = words.current?.getBoundingClientRect();
      const label = sign.current?.getBoundingClientRect();
      const inside = (r?: DOMRect) => (r ? { left: r.left - box.left, top: r.top - box.top, width: r.width, height: r.height } : null);
      const walked = room > 0 ? Math.min(1, Math.max(0, (past - tall * 0.3) / (room - tall * 0.3))) : 0;
      painter.walk(walked ** 1.3, stepped);
      painter.clear(inside(text), stepped > 0.8 ? inside(label) : null);
      setWalking(stepped > 0.8);
    };
    const measure = () => {
      if (!painter) return;
      const top = walk.getBoundingClientRect().top;
      painter.resize(area.clientWidth, area.clientHeight, (words.current?.getBoundingClientRect().bottom ?? 0) - top);
      follow();
    };
    const paint = () => painter?.paint(colour("--panel"), colour("--floor"), document.documentElement.classList.contains("dark"));

    const resized = new ResizeObserver(measure);
    const themed = new MutationObserver(paint);
    const visible = new IntersectionObserver(([entry]) => painter?.pause(!entry.isIntersecting));
    const print = getComputedStyle(document.documentElement).getPropertyValue("--font-print");

    Promise.all([loadShelf(), document.fonts.load(`600 27px ${print}`)])
      .then(([books]) => {
        if (gone) return;
        painter = new Scene(node, gl, books, still);
        painter.onYear = (index) => setYear(painter?.years[index] ?? null);
        painter.onFail = flatten;
        ripple.current = () => painter?.ripple();
        paint();
        measure();
        painter.letter(area.clientWidth > 1000 ? 1 : 0.6, SPINES);
        setScene({ painter, books });
        resized.observe(area);
        if (words.current) resized.observe(words.current);
        themed.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
        visible.observe(area);
        window.addEventListener("scroll", follow, { passive: true });
      })
      .catch(flatten);

    return () => {
      gone = true;
      window.removeEventListener("scroll", follow);
      resized.disconnect();
      themed.disconnect();
      visible.disconnect();
      painter?.destroy();
    };
  }, [ripple, still, words]);

  return (
    <div
      ref={stage}
      className="aisle-stage"
      onPointerMove={(e) => tag.move(e)}
      onPointerLeave={tag.leave}
      onClick={(e) => {
        if (!scene) return;
        const area = e.currentTarget.getBoundingClientRect();
        const spot = scene.painter.at(e.clientX - area.left, e.clientY - area.top);
        if (!spot) return;
        const [name, citation, pages, kind] = scene.books[spot.book];
        tag.leave();
        openJudgment({ name, citation, pages, kind });
      }}
    >
      <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full" />
      <div ref={sign} aria-hidden={!walking} data-shown={walking} className="aisle-sign">
        {year && (
          <>
            <p key={year.year} className="aisle-year">
              {year.year}
            </p>
            <ul className="mx-auto grid w-fit gap-y-1 text-left">
              {year.counts.map((count, kind) => (
                <li key={kind} className="flex items-center gap-2.5">
                  <i aria-hidden className={`k${kind} swatch`} />
                  <b className="w-[2.1em] text-right font-semibold tabular-nums">{count}</b>
                  {KIND_WORDS[kind]}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-center text-[15px] text-soft">Press any book to open it.</p>
          </>
        )}
      </div>
      {tag.node}
    </div>
  );
}
