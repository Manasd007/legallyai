"use client";

import { useCallback, useRef, useState, type PointerEvent } from "react";
import { KIND_WORDS, caseTitle, type Book } from "@/lib/shelf";

type Shelf = {
  books: Book[];
  painter: {
    at: (x: number, y: number) => { book: number } | undefined;
    point: (at: { x: number; y: number } | null) => void;
  };
};

export function useWallTag(wall: Shelf | null) {
  const tag = useRef<HTMLDivElement>(null);
  const [book, setBook] = useState<Book | null>(null);

  const leave = useCallback(() => {
    wall?.painter.point(null);
    setBook(null);
  }, [wall]);

  const move = useCallback(
    (e: PointerEvent<HTMLElement>, over?: Book) => {
      if (!wall || e.pointerType !== "mouse") return;
      const box = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - box.left;
      const y = e.clientY - box.top;
      const slot = over ? undefined : wall.painter.at(x, y);
      wall.painter.point(over ? null : { x, y });
      const found = over ?? (slot ? wall.books[slot.book] : null);
      setBook((was) => (was?.[1] === found?.[1] ? was : found));
      const node = tag.current;
      if (!node) return;
      const left = Math.min(box.width - 310, Math.max(8, x + 16));
      const top = y + 110 > box.height ? y - 96 : y + 22;
      node.style.transform = `translate(${left}px, ${Math.max(6, top)}px)`;
    },
    [wall],
  );

  const node = (
    <div ref={tag} aria-hidden hidden={!book} className="wall-tag">
      {book && (
        <>
          <b className="block font-print text-[16px] font-semibold leading-tight">{caseTitle(book[0])}</b>
          {book[1]}. {KIND_WORDS[book[3]]}. {book[2]} {book[2] === 1 ? "page" : "pages"}.
        </>
      )}
    </div>
  );

  return { move, leave, node };
}
