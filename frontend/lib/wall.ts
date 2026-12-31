import { yearOf, type Book } from "@/lib/shelf";

type Slot = { book: number; x: number; row: number; w: number; h: number; lift: number; glow: number };
type Group = { x: number; row: number; w: number };
type Plate = { text: string; x: number; row: number };
type Row = { x: number; y: number };
type Blocked = { top: number; width: number; height: number };
export type WallSize = { width: number; height: number; row: number; blocked?: Blocked; scale?: number; start?: number };

const TONES = [
  [163, 34, 45],
  [47, 75, 128],
  [192, 138, 78],
  [216, 204, 195],
];
const WALL = "28,10,12";
export const BOARD = 6;
const REACH = 46;
const BAND = 84;
const INTRO_ROW = 620;
const INTRO_STEP = 70;
const SWEEP = 820;
const GROUP = 26;

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const clamp = (v: number) => Math.min(1, Math.max(0, v));

export class WallPainter {
  slots: Slot[] = [];
  rowHeight = 0;
  private rows: Row[] = [];
  private plates: Plate[] = [];
  private groups: Group[] = [];
  private byCitation = new Map<string, Slot>();
  private base = document.createElement("canvas");
  private ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private ratio = 1;
  private frame = 0;
  private dim = 0;
  private dimTo = 0;
  private focus: Set<number> | null = null;
  private pointer: { x: number; y: number } | null = null;
  private introAt: number | null = null;
  private sweepAt: number | null = null;
  private looping = false;
  private paused = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private still: boolean,
  ) {
    this.ctx = canvas.getContext("2d")!;
  }

  resize(books: Book[], size: WallSize) {
    this.width = size.width;
    this.height = size.height;
    this.ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.arrange(books, size);
    this.paintBase(books);
    this.canvas.width = this.base.width;
    this.canvas.height = this.base.height;
    this.wake();
  }

  private arrange(books: Book[], { width, height, row, blocked, scale, start = 0 }: WallSize) {
    this.rowHeight = row;
    this.rows = [];
    for (let y = 0; y < height; y += row) {
      const beside = !!blocked && y >= blocked.top && y < blocked.top + blocked.height;
      if (beside && blocked.width >= width) y = blocked.top + blocked.height;
      this.rows.push({ y, x: beside && blocked.width < width ? blocked.width : 0 });
    }
    const count = this.rows.length;
    const roomy = row > 50;
    const thin = roomy ? 1.5 : 1;
    const gap = roomy ? 0.4 : 0.2;

    const place = (s: number, partial: boolean) => {
      const slots: Slot[] = [];
      const plates: Plate[] = [];
      let r = 0;
      let x = this.rows[0].x + 3;
      let year = "";
      const nextRow = () => {
        r += 1;
        if (r >= count) return false;
        x = this.rows[r].x + 3;
        return true;
      };
      for (let i = start; i < books.length; i += 1) {
        const bookYear = yearOf(books[i][1]);
        if (bookYear !== year) {
          year = bookYear;
          if (x + 20 > width && !nextRow()) return partial ? { slots, plates } : null;
          plates.push({ text: year, x, row: r });
          x += 20;
        }
        const w = Math.max(thin, books[i][2] * s);
        const left = width - x;
        if (w > left && x > this.rows[r].x + 4 && (left < w * 0.5 || left < 3) && !nextRow()) {
          return partial ? { slots, plates } : null;
        }
        slots.push({ book: i, x, row: r, w, h: row - 13 - ((i * 31) % 6), lift: 0, glow: 0 });
        x += w + gap;
      }
      return { slots, plates };
    };

    let placed = scale ? place(scale, true) : null;
    if (!placed) {
      let low = 0.001;
      let high = 1.4;
      for (let i = 0; i < 20; i += 1) {
        const mid = (low + high) / 2;
        const attempt = place(mid, false);
        if (attempt) {
          placed = attempt;
          low = mid;
        } else high = mid;
      }
      placed ??= place(low, true)!;
    }
    this.slots = placed.slots;
    this.plates = placed.plates;
    this.groups = [];
    for (const slot of this.slots) {
      const last = this.groups.at(-1);
      const joins = last?.row === slot.row && last.w < GROUP && slot.x - (last.x + last.w) < 1;
      if (joins) last.w = slot.x + slot.w - last.x;
      else this.groups.push({ x: slot.x, row: slot.row, w: slot.w });
    }
    this.byCitation = new Map(this.slots.map((slot) => [books[slot.book][1], slot]));
  }

  private paintBase(books: Book[]) {
    this.base.width = Math.max(1, Math.round(this.width * this.ratio));
    this.base.height = Math.max(1, Math.round(this.height * this.ratio));
    const g = this.base.getContext("2d")!;
    g.scale(this.ratio, this.ratio);
    g.fillStyle = `rgb(${WALL})`;
    g.fillRect(0, 0, this.width, this.height);
    this.rows.forEach((row) => this.paintBoard(g, row));
    for (const slot of this.slots) {
      const kind = books[slot.book][3];
      const foot = this.rows[slot.row].y + this.rowHeight - BOARD;
      const y = foot - slot.h;
      const shade = 0.78 + (((slot.book * 7919) % 97) / 97) * 0.42;
      g.fillStyle = `rgb(${TONES[kind].map((v) => Math.min(255, Math.round(v * shade))).join(",")})`;
      g.fillRect(slot.x, y, slot.w, slot.h);
      if (slot.w <= 2.6) continue;
      const edge = Math.min(2, slot.w * 0.25);
      g.fillStyle = "#ffffff2e";
      g.fillRect(slot.x, y, Math.min(1.4, slot.w * 0.2), slot.h);
      g.fillStyle = "#00000040";
      g.fillRect(slot.x + slot.w - edge, y, edge, slot.h);
      g.fillStyle = kind > 1 ? "#1d0f1180" : "#e9c684b0";
      g.fillRect(slot.x, y + slot.h * 0.09, slot.w, 1.6);
      g.fillRect(slot.x, foot - slot.h * 0.12, slot.w, 1.6);
      if (kind === 1) g.fillRect(slot.x, y + slot.h * 0.32, slot.w, slot.h * 0.16);
      if (slot.w > 9) g.fillRect(slot.x + slot.w * 0.18, y + slot.h * 0.26, slot.w * 0.64, slot.h * 0.2);
    }
    const tall = Math.min(46, this.rowHeight - 14);
    g.font = `600 ${this.rowHeight > 50 ? 15 : 12}px ${getComputedStyle(document.body).fontFamily}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (const plate of this.plates) {
      const foot = this.rows[plate.row].y + this.rowHeight - BOARD;
      g.fillStyle = "#fff";
      g.fillRect(plate.x, foot - tall, 19, tall);
      g.save();
      g.translate(plate.x + 9.5, foot - tall / 2);
      g.rotate(-Math.PI / 2);
      g.fillStyle = "#1d0f11";
      g.fillText(plate.text, 0, 1);
      g.restore();
    }
  }

  private paintBoard(g: CanvasRenderingContext2D, row: Row) {
    const y = row.y + this.rowHeight - BOARD;
    g.fillStyle = "#4a2a22";
    g.fillRect(row.x, y, this.width - row.x, BOARD);
    g.fillStyle = "#7b4b37";
    g.fillRect(row.x, y, this.width - row.x, 1.5);
  }

  slotOf(citation: string) {
    return this.byCitation.get(citation);
  }

  top(slot: Slot) {
    return this.rows[slot.row].y;
  }

  at(x: number, y: number) {
    return this.slots.find((s) => {
      const top = this.rows[s.row].y;
      return y >= top && y < top + this.rowHeight && x >= s.x - 0.4 && x <= s.x + s.w + 0.4;
    });
  }

  fill() {
    if (this.still) return;
    this.introAt = performance.now();
    this.wake();
  }

  sweep(loop = false) {
    this.looping = loop;
    if (this.still) return;
    this.sweepAt = performance.now();
    this.wake();
  }

  settle() {
    this.looping = false;
  }

  shade(amount: number) {
    this.dimTo = amount;
    if (this.still) this.dim = amount;
    this.wake();
  }

  highlight(citations: Iterable<string> | null) {
    this.focus = citations
      ? new Set([...citations].map((c) => this.byCitation.get(c)?.book).filter((b): b is number => b !== undefined))
      : null;
    this.wake();
  }

  point(at: { x: number; y: number } | null) {
    this.pointer = at;
    this.wake();
  }

  pause(paused: boolean) {
    this.paused = paused;
    if (paused) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    } else this.wake();
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.paused = true;
  }

  private wake() {
    if (!this.frame && !this.paused) this.frame = requestAnimationFrame(this.draw);
  }

  private blit(x: number, y: number, w: number, h: number, dy = 0) {
    const r = this.ratio;
    if (w <= 0 || h <= 0) return;
    this.ctx.drawImage(this.base, x * r, y * r, w * r, h * r, x, y + dy, w, h);
  }

  private drawSweep(time: number) {
    const g = this.ctx;
    const tall = this.rowHeight - BOARD;
    for (const { x, row: r, w } of this.groups) {
      const row = this.rows[r];
      const travel = clamp((time - r * 16) / SWEEP);
      const band = row.x - BAND + travel * (this.width - row.x + BAND * 2);
      const near = 1 - Math.abs(band - x - w / 2) / BAND;
      if (near <= 0) continue;
      const rise = 7 * near;
      this.blit(x, row.y + rise, w, tall - rise, -rise);
      g.fillStyle = `rgb(${WALL})`;
      g.fillRect(x, row.y + tall - rise, w, rise);
      const shade = this.dim * (1 - near);
      if (shade <= 0.01) continue;
      g.fillStyle = `rgba(${WALL},${shade})`;
      g.fillRect(x, row.y, w, tall);
    }
  }

  private draw = (now: number) => {
    this.frame = 0;
    const g = this.ctx;
    const { width, rows, rowHeight } = this;
    let busy = false;
    g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);

    this.dim += (this.dimTo - this.dim) * 0.14;
    if (Math.abs(this.dimTo - this.dim) > 0.005) busy = true;
    else this.dim = this.dimTo;

    const introTime = this.introAt === null ? Infinity : now - this.introAt;
    const introEnds = INTRO_ROW + rows.length * INTRO_STEP;
    if (introTime < introEnds) busy = true;
    else this.introAt = null;

    let sweepTime = this.sweepAt === null ? -1 : now - this.sweepAt;
    if (sweepTime > SWEEP + rows.length * 16) {
      if (this.looping) {
        this.sweepAt = now;
        sweepTime = 0;
      } else {
        this.sweepAt = null;
        sweepTime = -1;
      }
    }
    if (sweepTime >= 0) busy = true;

    const filling = introTime < introEnds;
    const edges = rows.map((row, r) =>
      filling ? row.x + easeOut(clamp((introTime - r * INTRO_STEP) / INTRO_ROW)) * (width - row.x + 70) : Infinity,
    );

    if (filling) {
      g.fillStyle = `rgb(${WALL})`;
      g.fillRect(0, 0, width, this.height);
      rows.forEach((row, r) => {
        this.paintBoard(g, row);
        this.blit(row.x, row.y, Math.min(width, edges[r] - 70) - row.x, rowHeight - BOARD);
      });
    } else this.blit(0, 0, width, this.height);
    if (this.dim > 0) {
      g.fillStyle = `rgba(${WALL},${this.dim})`;
      g.fillRect(0, 0, width, this.height);
    }
    if (sweepTime >= 0 && !filling) this.drawSweep(sweepTime);

    for (const slot of this.slots) {
      const row = rows[slot.row];
      const y = row.y + rowHeight - BOARD - slot.h;
      const centre = slot.x + slot.w / 2;
      const edge = edges[slot.row];
      if (edge !== Infinity) {
        const into = (edge - slot.x) / 70;
        if (into > 0 && into < 1 + slot.w / 70) {
          const drop = (1 - easeOut(clamp(into))) * rowHeight * 0.45;
          g.save();
          g.beginPath();
          g.rect(slot.x, row.y, slot.w, rowHeight - BOARD);
          g.clip();
          this.blit(slot.x, y, slot.w, slot.h, -drop);
          g.restore();
        }
        continue;
      }

      let want = this.focus?.has(slot.book) ? 1 : 0;
      if (this.pointer && this.pointer.y >= row.y && this.pointer.y < row.y + rowHeight) {
        const away = Math.max(0, Math.abs(this.pointer.x - centre) - slot.w / 2);
        if (away < REACH) want = Math.max(want, (1 - away / REACH) ** 1.4);
      }
      const ease = this.still ? 1 : 0.24;
      slot.lift += (want - slot.lift) * ease;
      slot.glow += (want - slot.glow) * ease;
      if (Math.abs(want - slot.lift) > 0.01) busy = true;
      else {
        slot.lift = want;
        slot.glow = want;
      }
      if (slot.lift < 0.01) continue;

      const rise = Math.min(rowHeight - BOARD - slot.h, 8) * slot.lift;
      g.fillStyle = `rgb(${WALL})`;
      g.fillRect(slot.x, y - rise, slot.w, slot.h + rise);
      this.blit(slot.x, y, slot.w, slot.h, -rise);
      const shade = this.dim * (1 - slot.glow);
      if (shade > 0.01) {
        g.fillStyle = `rgba(${WALL},${shade})`;
        g.fillRect(slot.x, y - rise, slot.w, slot.h);
      }
    }
    if (busy) this.wake();
  };
}
