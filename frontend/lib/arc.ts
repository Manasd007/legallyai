import { yearOf, type Book } from "@/lib/shelf";

type Line = { book: number; x: number; y: number; dx: number; dy: number; long: number };
type Raised = { book: number; to: number; now: number };

const LIGHT = ["163,34,45", "47,75,128", "168,112,48", "150,134,126"];
const DARK = ["224,84,96", "118,152,220", "214,164,106", "168,154,148"];
const NEAR = 34;
const DRAWING = 1100;

const easeOut = (t: number) => 1 - (1 - t) ** 3;

export class Arc {
  private lines: Line[] = [];
  private raised = new Map<number, Raised>();
  private base = document.createElement("canvas");
  private ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private ratio = 1;
  private crown = 0;
  private radius = 1;
  private dark = false;
  private quiet = 1;
  private quietTo = 1;
  private pointer: number | null = null;
  private lift = 0;
  private begun: number | null = null;
  private frame = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private books: Book[],
    private still: boolean,
  ) {
    this.ctx = canvas.getContext("2d")!;
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.ratio = Math.min(window.devicePixelRatio || 1, 2);
    const sag = Math.min(96, width * 0.085);
    this.crown = height - sag - 40;
    this.radius = (width * width) / 4 / (2 * sag) + sag / 2;
    const scale = width < 700 ? 2.4 : 3.6;
    const last = this.books.length - 1;
    this.lines = this.books.map(([, , pages], book) => {
      const x = (book / last) * (width - 8) + 4;
      const off = x - width / 2;
      const up = Math.sqrt(this.radius ** 2 - off ** 2);
      return {
        book,
        x,
        y: this.crown + this.radius - up,
        dx: off / this.radius,
        dy: -up / this.radius,
        long: Math.min(64, 5 + Math.sqrt(pages) * scale),
      };
    });
    this.canvas.width = Math.round(width * this.ratio);
    this.canvas.height = Math.round(height * this.ratio);
    if (this.begun === null) this.begun = this.still ? -Infinity : performance.now();
    this.settle();
  }

  paint(dark: boolean) {
    this.dark = dark;
    if (this.lines.length) this.settle();
  }

  private tone(book: number) {
    return (this.dark ? DARK : LIGHT)[this.books[book][3]];
  }

  private settle() {
    this.base.width = this.canvas.width;
    this.base.height = this.canvas.height;
    const g = this.base.getContext("2d")!;
    g.scale(this.ratio, this.ratio);
    const styles = getComputedStyle(document.documentElement);
    const slim = this.width / this.lines.length;
    g.lineWidth = Math.max(0.55, Math.min(1.1, slim * 0.8));
    for (const line of this.lines) {
      g.strokeStyle = `rgba(${this.tone(line.book)},${this.width < 700 ? 0.5 : 0.85})`;
      g.beginPath();
      g.moveTo(line.x, line.y);
      g.lineTo(line.x + line.dx * line.long, line.y + line.dy * line.long);
      g.stroke();
    }
    g.fillStyle = `rgb(${styles.getPropertyValue("--soft").trim().split(" ").join(",")})`;
    g.font = `500 ${this.width < 700 ? 12 : 14}px ${styles.getPropertyValue("--font-ui")}`;
    g.textAlign = "left";
    let year = "";
    const every = this.width < 520 ? 3 : this.width < 900 ? 2 : 1;
    for (const line of this.lines) {
      const next = yearOf(this.books[line.book][1]);
      if (next === year) continue;
      year = next;
      if ((Number(year) - 2015) % every) continue;
      g.save();
      g.translate(line.x, line.y);
      g.rotate(Math.asin(line.dx));
      g.fillText(year, 0, 21);
      g.restore();
    }
    this.wake();
  }

  spot(citation: string) {
    const book = this.books.findIndex((b) => b[1] === citation);
    return book < 0 ? undefined : { book, x: this.lines[book].x, y: this.lines[book].y };
  }

  get ceiling() {
    return this.crown;
  }

  raise(tops: Map<number, number>) {
    for (const line of this.raised.values()) line.to = 0;
    for (const [book, top] of tops) {
      const { y, long } = this.lines[book];
      const was = this.raised.get(book);
      this.raised.set(book, { book, to: y - top, now: was?.now ?? long });
    }
    this.quietTo = tops.size ? 0.42 : 1;
    this.wake();
  }

  at(x: number, y: number): { book: number } | undefined {
    if (!this.lines.length) return undefined;
    const book = Math.round(((x - 4) / (this.width - 8)) * (this.lines.length - 1));
    const line = this.lines[Math.max(0, Math.min(this.lines.length - 1, book))];
    return y < line.y + 6 && y > line.y - 78 ? line : undefined;
  }

  point(at: { x: number; y: number } | null) {
    this.pointer = at && this.at(at.x, at.y) ? at.x : null;
    this.wake();
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.frame = -1;
  }

  private wake() {
    if (!this.frame) this.frame = requestAnimationFrame(this.draw);
  }

  private draw = (now: number) => {
    this.frame = 0;
    const { ctx: g, width, height } = this;
    let busy = false;
    const ease = (from: number, to: number, close: number) => {
      if (this.still || Math.abs(to - from) < close) return to;
      busy = true;
      return from + (to - from) * 0.17;
    };
    this.quiet = ease(this.quiet, this.quietTo, 0.005);
    this.lift = ease(this.lift, this.pointer === null ? 0 : 1, 0.01);

    g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    g.clearRect(0, 0, width, height);
    const drawn = Math.min(1, (now - (this.begun ?? now)) / DRAWING);
    if (drawn < 1) busy = true;
    const reach = (easeOut(drawn) * width) / 2;
    g.save();
    if (drawn < 1) {
      g.beginPath();
      g.rect(width / 2 - reach, 0, reach * 2, height);
      g.clip();
    }
    g.globalAlpha = this.quiet;
    g.drawImage(this.base, 0, 0, width, height);
    g.restore();

    if (this.pointer !== null && this.lift > 0) {
      g.lineWidth = 1.4;
      for (const line of this.lines) {
        const away = Math.abs(line.x - this.pointer);
        if (away > NEAR) continue;
        const long = line.long + 26 * (1 - away / NEAR) ** 2 * this.lift;
        g.strokeStyle = `rgb(${this.tone(line.book)})`;
        g.beginPath();
        g.moveTo(line.x, line.y);
        g.lineTo(line.x + line.dx * long, line.y + line.dy * long);
        g.stroke();
      }
    }

    g.lineWidth = 2;
    for (const line of this.raised.values()) {
      line.now = ease(line.now, line.to, 0.5);
      if (line.now <= 0.5) {
        this.raised.delete(line.book);
        continue;
      }
      const { x, y } = this.lines[line.book];
      g.strokeStyle = `rgb(${this.tone(line.book)})`;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x, y - line.now);
      g.stroke();
    }
    if (busy) this.wake();
  };
}
