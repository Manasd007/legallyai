"use client";

import { Fragment, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useOpenJudgment } from "@/components/shelf/Judgment";
import { Volume } from "@/components/shelf/Volume";
import { useStill } from "@/lib/motion";
import { yearOf, type Book } from "@/lib/shelf";

type Order = "closest" | "ended" | "year";

const ORDERS: { key: Order; label: string; says: string }[] = [
  {
    key: "closest",
    label: "Closest first",
    says: "The search puts the judgment most like your facts first. Being similar doesn’t mean it goes your way, so the next step is to see how each one ended.",
  },
  {
    key: "ended",
    label: "By how they ended",
    says: "Nine appeals were allowed, one was dismissed and four ended in between, for example partly allowed. That count is what the outlook is built on.",
  },
  {
    key: "year",
    label: "By year",
    says: "Later judgments can explain or limit earlier ones, so check the newest before you lean on an old one. The library covers 2015 to 2024.",
  },
];

const ENDINGS = ["Allowed", "Dismissed", "In between", "Not recorded"];

export function SortShelf({ books }: { books: Book[] }) {
  const [order, setOrder] = useState<Order>("closest");
  const still = useStill();
  const openJudgment = useOpenJudgment();
  const nodes = useRef(new Map<string, HTMLButtonElement>());
  const before = useRef<Map<string, DOMRect> | null>(null);

  const sorted = useMemo(() => {
    const list = books.map((book) => ({ book, group: "" }));
    if (order === "ended") {
      return list
        .map((item) => ({ ...item, group: ENDINGS[item.book[3]] }))
        .sort((a, b) => a.book[3] - b.book[3]);
    }
    if (order === "year") {
      return list
        .map((item) => ({ ...item, group: yearOf(item.book[1]) }))
        .sort((a, b) => a.group.localeCompare(b.group));
    }
    return list;
  }, [books, order]);

  function reorder(next: Order) {
    before.current = new Map([...nodes.current].map(([key, node]) => [key, node.getBoundingClientRect()]));
    setOrder(next);
  }

  useLayoutEffect(() => {
    const was = before.current;
    before.current = null;
    if (!was || still) return;
    let i = 0;
    for (const [key, node] of nodes.current) {
      const from = was.get(key);
      const to = node.getBoundingClientRect();
      if (!from) continue;
      const x = from.left - to.left;
      const y = from.top - to.top;
      if (!x && !y) continue;
      node.animate(
        [
          { transform: `translate(${x}px, ${y}px)` },
          { transform: `translate(${x}px, ${y - 26}px)`, offset: 0.22 },
          { transform: `translate(0, -26px)`, offset: 0.78 },
          { transform: "none" },
        ],
        { duration: 820, delay: i * 22, easing: "cubic-bezier(.4,0,.2,1)", fill: "backwards" },
      );
      i += 1;
    }
  }, [order, still]);

  const says = ORDERS.find((o) => o.key === order)!.says;

  return (
    <div>
      <div className="page-width grid gap-x-16 gap-y-6 pb-8 pt-[clamp(56px,8vw,120px)] lg:grid-cols-[1.1fr_1fr] lg:items-end">
        <h2 className="text-[clamp(34px,4.6vw,72px)] leading-[1.02]">Put the fourteen in any order.</h2>
        <div>
          <p>
            These are the judgments that came back for “I was dismissed after 12 years with no notice and no inquiry”.
            Move them around, or open one.
          </p>
          <div role="group" aria-label="Order the judgments" className="choices mt-5">
            {ORDERS.map((o) => (
              <button key={o.key} type="button" aria-pressed={order === o.key} onClick={() => reorder(o.key)}>
                {o.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="on-wall shelf-boards overflow-hidden [--shelf-row:212px] md:[--shelf-row:252px]">
        <div className="page-width flex flex-wrap items-end justify-start gap-x-[5px]">
          {sorted.map(({ book, group }, i) => (
            <Fragment key={book[1]}>
              {group && group !== sorted[i - 1]?.group && (
                <span className={`shelf-row-item ${i ? "ml-2 md:ml-4" : ""}`}>
                  <span key={group} className="plate">
                    {group}
                  </span>
                </span>
              )}
              <span className="shelf-row-item grows">
                <Volume
                  ref={(node) => {
                    if (node) nodes.current.set(book[1], node);
                    else nodes.current.delete(book[1]);
                  }}
                  name={book[0]}
                  citation={book[1]}
                  kind={book[3]}
                  onClick={() => openJudgment({ name: book[0], citation: book[1], pages: book[2], kind: book[3] })}
                  className="h-[178px] md:h-[212px] lg:!w-full"
                  textClass="text-[15px] md:text-[17px]"
                  style={{ width: Math.min(84, 44 + book[2] * 0.55) }}
                />
              </span>
            </Fragment>
          ))}
        </div>
      </div>
      <div className="page-width py-6">
        <p aria-live="polite" className="max-w-[46rem] lg:min-h-[3em]">
          {says}
        </p>
      </div>
    </div>
  );
}
