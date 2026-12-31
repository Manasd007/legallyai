"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { loadShelf, type Book } from "@/lib/shelf";
import { WallPainter, type WallSize } from "@/lib/wall";
import { useStill } from "@/lib/motion";

export type WallState = { painter: WallPainter; books: Book[]; size: WallSize; seen: boolean };

export function useWall(
  canvas: RefObject<HTMLCanvasElement | null>,
  measure: () => WallSize,
  watched: RefObject<HTMLElement | null>[] = [],
): WallState | null {
  const still = useStill();
  const [state, setState] = useState<WallState | null>(null);
  const latest = useRef({ measure, watched });

  useEffect(() => {
    latest.current = { measure, watched };
  });

  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const painter = new WallPainter(node, still);
    let books: Book[] | null = null;
    let last = "";
    let timer: ReturnType<typeof setTimeout>;
    let seen = false;

    const arrange = () => {
      if (!books) return;
      const size = latest.current.measure();
      const stamp = JSON.stringify(size);
      if (stamp === last || size.width < 40 || size.height < 20) return;
      last = stamp;
      painter.resize(books, size);
      setState({ painter, books, size, seen });
    };

    const resized = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(arrange, 90);
    });
    const visible = new IntersectionObserver(([entry]) => {
      painter.pause(!entry.isIntersecting);
      if (!entry.isIntersecting || seen || !books) return;
      seen = true;
      painter.fill();
      setState((was) => (was ? { ...was, seen } : was));
    });

    let gone = false;
    Promise.all([loadShelf(), document.fonts.ready])
      .then(([shelf]) => {
        if (gone) return;
        books = shelf;
        arrange();
        for (const ref of [canvas, ...latest.current.watched]) if (ref.current) resized.observe(ref.current);
        visible.observe(node);
      })
      .catch(() => undefined);

    return () => {
      gone = true;
      clearTimeout(timer);
      resized.disconnect();
      visible.disconnect();
      painter.destroy();
    };
  }, [canvas, still]);

  return state;
}
