"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useWall } from "@/components/shelf/useWall";
import { useWallTag } from "@/components/shelf/WallTag";
import { useOpenJudgment } from "@/components/shelf/Judgment";
import { TRACE } from "@/lib/examples";

const STEPS = [
  {
    count: "2,000",
    title: "It starts with the whole shelf",
    body: "The library holds 2,000 Supreme Court of India judgments, 200 from each year from 2015 to 2024. They are cut into 88,988 passages, so the search can find the right paragraph and not only the right case.",
    citations: null,
  },
  {
    count: "41",
    title: "Two searches run side by side",
    body: "One looks for passages that mean the same thing as what you wrote. The other looks for the same words. Each brings back 40 passages. For this question the two lists came to 72 passages, from 41 judgments.",
    citations: TRACE.searched,
  },
  {
    count: "15",
    title: "A closer read puts them in order",
    body: "A second model reads the 40 strongest passages against your question, one at a time, and ranks them. The best 20 are kept. Here they came from 15 judgments.",
    citations: TRACE.reread,
  },
  {
    count: "14",
    title: "Then it counts how they ended",
    body: "One of the 15 has no outcome recorded, so it is left out. Of the other 14, the appeal was allowed in 9, dismissed in 1, and 4 ended somewhere in between. This count is what the outlook rests on.",
    citations: TRACE.counted,
  },
  {
    count: "4",
    title: "The closest passages are used to write the answer",
    body: "The five best passages came from 4 judgments. They go to the model that writes the analysis, with up to two more passages from each judgment for context. If it names a judgment that wasn’t among the ones found, the answer is rewritten without it or held back.",
    citations: TRACE.written,
  },
];

export function Narrowing() {
  const [step, setStep] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const openJudgment = useOpenJudgment();
  const measure = useCallback(() => {
    const node = canvas.current;
    return {
      width: node?.clientWidth ?? 0,
      height: node?.clientHeight ?? 0,
      row: window.innerWidth <= 1000 ? 30 : 74,
    };
  }, []);
  const wall = useWall(canvas, measure);
  const tag = useWallTag(wall);

  useEffect(() => {
    const items = [...(list.current?.children ?? [])];
    const phone = window.innerWidth <= 1000;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.find((e) => e.isIntersecting);
        if (entry) setStep(items.indexOf(entry.target));
      },
      { rootMargin: phone ? "-62% 0px -37% 0px" : "-50% 0px -49% 0px" },
    );
    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!wall) return;
    const { citations } = STEPS[step];
    wall.painter.highlight(citations);
    wall.painter.shade(citations ? 0.74 : 0);
    if (step === 1) wall.painter.sweep();
  }, [wall, step]);

  return (
    <section className="grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <div className="on-wall sticky top-0 z-[1] h-[46vh] self-start overflow-hidden bg-wall lg:h-screen">
        <div
          className="absolute inset-0"
          onPointerMove={(e) => tag.move(e)}
          onPointerLeave={tag.leave}
          onClick={(e) => {
            const area = e.currentTarget.getBoundingClientRect();
            const slot = wall?.painter.at(e.clientX - area.left, e.clientY - area.top);
            if (!wall || !slot) return;
            const [name, citation, pages, kind] = wall.books[slot.book];
            openJudgment({ name, citation, pages, kind });
          }}
        >
          <canvas ref={canvas} aria-hidden className="h-full w-full" />
          {tag.node}
        </div>
        <p aria-hidden key={STEPS[step].count} className="count-plate">
          <b>{STEPS[step].count}</b>
          judgments
        </p>
      </div>
      <ol ref={list} className="px-[max(18px,4vw)] lg:pl-[clamp(32px,5vw,88px)]">
        {STEPS.map((item, i) => (
          <li
            key={item.title}
            aria-current={step === i ? "step" : undefined}
            className="flex min-h-[62vh] flex-col justify-center py-10 transition-opacity duration-300 lg:min-h-screen lg:opacity-70 lg:aria-[current]:opacity-100"
          >
            <h2 className="text-[clamp(30px,3.4vw,54px)] leading-[1.04]">{item.title}</h2>
            <p className="mt-4 max-w-[34rem] text-[18px]">{item.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
