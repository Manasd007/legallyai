import type { WallState } from "@/components/shelf/useWall";
import type { Book } from "@/lib/shelf";
import { BOARD } from "@/lib/wall";

type Pulled = { book: Book; style: Record<string, string | number> };

export function pullVolumes(wall: WallState, citations: string[]): Pulled[] {
  const { painter, books, size } = wall;
  const { row, blocked } = size;
  if (!blocked) return [];
  const wide = window.innerWidth > 1000;
  const roomy = window.innerWidth >= 1700;
  const w = roomy ? 56 : wide ? 46 : 42;
  const h = roomy ? 184 : wide ? 152 : 138;
  const under = blocked.width >= size.width;
  const left = under ? 4 : blocked.width + 4;
  const right = size.width - w - 4;
  const first = (under ? blocked.top + blocked.height : blocked.top) + Math.ceil((h + BOARD) / row) * row - BOARD - h;
  const shelves = Math.max(0, Math.floor((size.height - h - first) / row));
  const placed: { x: number; y: number }[] = [];

  return citations
    .map((citation) => painter.slotOf(citation))
    .filter((slot) => slot !== undefined)
    .sort((a, b) => a.row - b.row || a.x - b.x)
    .map((slot, i, slots) => {
      const slotTop = painter.top(slot);
      const wantX = left + (slot.x / size.width) * (right - left);
      const wantShelf = Math.round((i / Math.max(1, slots.length - 1)) * shelves);
      let best = { x: left, y: first, d: Infinity };
      for (let shelf = 0; shelf <= shelves; shelf += 1) {
        const y = first + shelf * row;
        for (let x = left; x <= right; x += 2) {
          const d = Math.abs(x - wantX) + Math.abs(shelf - wantShelf) * row * 3;
          if (d < best.d && !placed.some((p) => Math.abs(p.x - x) < w + 4 && Math.abs(p.y - y) < h + 4)) {
            best = { x, y, d };
          }
        }
      }
      placed.push(best);
      return {
        book: books[slot.book],
        style: {
          left: best.x,
          top: best.y,
          width: w,
          height: h,
          "--i": i,
          "--from-x": `${slot.x + slot.w / 2 - best.x - w / 2}px`,
          "--from-y": `${slotTop + row - BOARD - slot.h / 2 - best.y - h / 2}px`,
          "--from-w": Math.max(0.05, slot.w / w),
          "--from-h": slot.h / h,
        },
      };
    });
}
