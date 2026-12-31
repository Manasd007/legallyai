"use client";

import { useCallback, useEffect, useRef } from "react";
import { useWall } from "@/components/shelf/useWall";

export function WallStrip({ start }: { start: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const measure = useCallback(() => {
    const node = canvas.current;
    return { width: node?.clientWidth ?? 0, height: node?.clientHeight ?? 0, row: 62, scale: 0.2, start };
  }, [start]);
  const wall = useWall(canvas, measure);
  const painter = wall?.painter;
  const seen = !!wall?.seen;

  useEffect(() => {
    if (!painter || !seen) return;
    const timer = setTimeout(() => painter.sweep(true), 780);
    return () => clearTimeout(timer);
  }, [painter, seen]);

  return (
    <div aria-hidden className="h-[124px] overflow-hidden bg-wall">
      <canvas ref={canvas} className="h-full w-full" />
    </div>
  );
}
