import { spineTitle, yearOf, type Book } from "@/lib/shelf";

type Spot = { book: number; side: number; z: number; y: number; w: number; h: number };
export type AisleYear = { year: string; first: number; z: number; counts: number[] };
type Area = { left: number; top: number; width: number; height: number };
type Lens = { horizon: number; aisle: number; eye: number };

const ROWS = 5;
const ROW = 0.42;
const PLINTH = 0.07;
const BOARD = 0.035;
const DEEP = 0.24;
const TOP = PLINTH + ROWS * ROW;
const SIGN = 0.12;
const END = 2.7;
const SPREAD = 0.45;
const COLUMNS = 5;
const CELL = [200, 72];
const LAYER = [1000, 2952];
const STRIP = 7;
const YEAR_CELL = 204;
const WAVE_SPEED = 13;
const INTRO = 2.4;
const SLOW = 0.026;

const GROUND = `
uniform vec3 u_paper;
uniform vec3 u_floor;
uniform vec4 u_words;
uniform vec4 u_sign;
uniform vec4 u_view;
vec3 ground(vec2 p) {
  float k = clamp((p.y - u_view.z) / (u_view.y - u_view.z), 0.0, 1.0);
  return mix(u_paper, u_floor, sqrt(k));
}
float cleared(vec4 box, vec2 p, float soft) {
  vec2 away = max(abs(p - box.xy) - box.zw, 0.0);
  return 1.0 - smoothstep(0.0, soft, length(away));
}
vec2 pixel() {
  return vec2(gl_FragCoord.x, u_view.y * u_view.w - gl_FragCoord.y) / u_view.w;
}
`;

const BACK_VERTEX = `#version 300 es
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const BACK_FRAGMENT = `#version 300 es
precision highp float;
${GROUND}
out vec4 colour;
void main() {
  colour = vec4(ground(pixel()), 1.0);
}`;

const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a_corner;
layout(location = 1) in vec4 a_place;
layout(location = 2) in vec4 a_look;
uniform vec3 u_eye;
uniform vec4 u_lens;
uniform float u_intro;
uniform float u_mirror;
uniform vec4 u_hot;
uniform vec3 u_waves;
out vec2 v_at;
out float v_far;
out float v_high;
flat out vec4 v_look;
flat out vec3 v_size;
flat out float v_face;
const float DEEP = ${DEEP.toFixed(3)};
void main() {
  float kind = a_look.y;
  float x = a_corner.x * DEEP;
  if (kind < 4.5) {
    float come = clamp((u_intro - max(a_place.x - u_eye.z, 0.0) * 0.055 - a_look.z * 0.4) / 0.55, 0.0, 1.0);
    float back = pow(1.0 - come, 3.0);
    float id = float(gl_InstanceID);
    float out_ = abs(id - u_hot.x) < 0.5 ? u_hot.y : abs(id - u_hot.z) < 0.5 ? u_hot.w : 0.0;
    vec3 near = vec3(a_place.x) - u_waves;
    vec3 swell = exp(-near * near * 5.0);
    float wave = max(swell.x, max(swell.y, swell.z));
    x += back * DEEP * 1.1 - out_ * 0.15 - wave * 0.075;
  } else if (kind < 5.5) {
    x = x * 1.1 - 0.012;
  } else {
    x = DEEP + a_corner.x * 0.02;
  }
  float y = a_place.y + a_corner.y * a_place.w;
  float z = a_place.x + a_corner.z * a_place.z;
  vec3 p = vec3(a_look.x * (u_lens.w + x), y * u_mirror, z) - u_eye;
  gl_Position = vec4(u_lens.x * p.x, u_lens.y * p.y + u_lens.z * p.z, (p.z * 40.06 - 4.8) / 39.94, p.z);
  v_at = a_corner.w < 0.5 ? a_corner.zy : a_corner.xy;
  if (a_look.x > 0.0) v_at.x = 1.0 - v_at.x;
  v_far = p.z;
  v_high = y;
  v_look = a_look;
  v_size = vec3(a_place.z, a_place.w, 0.0);
  v_face = a_corner.w;
}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DArray;
${GROUND}
uniform sampler2DArray u_names;
uniform float u_named;
uniform float u_mirror;
uniform float u_night;
in vec2 v_at;
in float v_far;
in float v_high;
flat in vec4 v_look;
flat in vec3 v_size;
flat in float v_face;
out vec4 colour;
const vec2 CELL = vec2(${CELL[0]}.0, ${CELL[1]}.0);
uniform vec2 u_cell;
void main() {
  float kind = v_look.y;
  vec3 tone = kind < 0.5 ? vec3(0.64, 0.133, 0.176)
    : kind < 1.5 ? vec3(0.184, 0.294, 0.502)
    : kind < 2.5 ? vec3(0.753, 0.541, 0.306)
    : kind < 3.5 ? vec3(0.847, 0.8, 0.765)
    : kind < 4.5 ? vec3(1.0)
    : kind < 5.5 ? vec3(0.44, 0.27, 0.2)
    : vec3(0.11, 0.045, 0.05);
  float w = v_size.x;
  float h = v_size.y;
  float label = floor(v_look.w + 0.5);
  float layer = floor(label / 256.0);
  float cell = label - layer * 256.0;
  float across = min(w * 0.86, h * 0.72 * CELL.y / CELL.x);
  float along = across * CELL.x / CELL.y;
  vec2 t = vec2((0.5 - v_at.y) * h / along, (0.5 - v_at.x) * w / across) + 0.5;
  vec2 uv = (vec2(mod(cell, ${COLUMNS}.0), floor(cell / ${COLUMNS}.0)) + t) * u_cell;
  float ink = texture(u_names, vec3(uv, max(layer, 0.0))).r;
  bool inside = all(greaterThan(t, vec2(0.01))) && all(lessThan(t, vec2(0.99)));
  if (kind < 3.5) {
    tone *= 0.84 + v_look.z * 0.32;
    if (v_face < 0.5) {
      float gilt = max(step(abs((1.0 - v_at.y) * h - 0.03), 0.004), step(abs(v_at.y * h - 0.03), 0.004));
      tone = mix(tone, kind > 1.5 ? vec3(0.2, 0.1, 0.1) : vec3(0.94, 0.81, 0.56), gilt * 0.8);
      float edge = min(v_at.x, 1.0 - v_at.x) * w;
      tone *= 0.62 + 0.38 * smoothstep(0.0, min(0.022, w * 0.3), edge);
      tone += 0.1 * (1.0 - smoothstep(0.0, 0.35, abs(v_at.x - 0.32))) * (1.0 - tone);
    }
  }
  if (v_face < 0.5 && label >= 0.0 && layer < u_named && inside) {
    tone = mix(tone, kind > 1.5 ? vec3(0.114, 0.059, 0.067) : vec3(1.0), ink);
  }
  if (v_face > 0.5) tone *= v_face < 1.5 ? 0.46 : v_face < 2.5 ? 0.88 : kind > 3.5 ? 0.84 : 0.5;
  tone *= mix(1.0, 0.86, u_night);
  vec2 at = pixel();
  vec3 behind = ground(at);
  float fog = 1.0 - exp(-pow(max(v_far - 1.2, 0.0) / 8.5, 1.5));
  vec3 seen = mix(tone, behind, fog);
  if (u_mirror < 0.0) seen = mix(behind, seen, 0.2 * max(0.0, 1.0 - v_high / 1.1));
  seen = mix(seen, behind, max(cleared(u_words, at, 110.0) * 0.97, cleared(u_sign, at, 120.0) * 0.94));
  colour = vec4(seen, 1.0);
}`;

const FACES = [
  [0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1],
  [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0],
  [0, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1],
  [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1],
];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const hash = (i: number) => ((i * 7919) % 97) / 97;

function shader(gl: WebGL2RenderingContext, kind: number, source: string) {
  const made = gl.createShader(kind)!;
  gl.shaderSource(made, source);
  gl.compileShader(made);
  return made;
}

function program(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const made = gl.createProgram()!;
  gl.attachShader(made, shader(gl, gl.VERTEX_SHADER, vertex));
  gl.attachShader(made, shader(gl, gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(made);
  const places = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(made, name));
    return places.get(name)!;
  };
  return { made, at };
}

export class Aisle {
  years: AisleYear[] = [];
  onYear: (index: number) => void = () => undefined;
  onFail: () => void = () => undefined;
  private spots: Spot[] = [];
  private length = 0;
  private count = 0;
  private back: ReturnType<typeof program>;
  private shelf: ReturnType<typeof program>;
  private names: WebGLTexture;
  private shape: WebGLVertexArrayObject;
  private buffers: WebGLBuffer[] = [];
  private width = 1;
  private height = 1;
  private ratio = 1;
  private rest: Lens = { horizon: 1, aisle: 1, eye: 1 };
  private stride: Lens = { horizon: 1, aisle: 1, eye: 1 };
  private lens: Lens = this.rest;
  private walked = 0;
  private walkedTo = 0;
  private stepped = 0;
  private steppedTo = 0;
  private look = { x: 0, y: 0 };
  private lookTo = { x: 0, y: 0 };
  private hot = { id: -1, amount: 0, was: -1, wasAmount: 0 };
  private waves = [-99, -99, -99];
  private words = [-9999, -9999, 0, 0];
  private sign = [-9999, -9999, 0, 0];
  private paper = [1, 1, 1];
  private floor = [1, 1, 1];
  private night = 0;
  private intro: number;
  private named = 0;
  private cell = [0, 0];
  private linked = false;
  private year = -1;
  private frame = 0;
  private last = 0;
  private late = 0;
  private stopped = false;
  private paused = false;
  private labelling: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private canvas: HTMLCanvasElement,
    private gl: WebGL2RenderingContext,
    private books: Book[],
    private still: boolean,
  ) {
    this.intro = still ? 99 : 0;
    this.back = program(gl, BACK_VERTEX, BACK_FRAGMENT);
    this.shelf = program(gl, VERTEX, FRAGMENT);
    this.names = gl.createTexture()!;
    this.shape = gl.createVertexArray()!;
    this.stack();
    this.dress();
    gl.enable(gl.DEPTH_TEST);
  }

  private stack() {
    let z = 0;
    let year = "";
    let ends = new Array<number>(ROWS * 2).fill(0);
    this.books.forEach(([, citation, pages, kind], i) => {
      if (yearOf(citation) !== year) {
        year = yearOf(citation);
        z = Math.max(...ends);
        this.years.push({ year, first: i, z, counts: [0, 0, 0, 0] });
        ends = ends.map(() => z + SIGN + 0.02);
      }
      this.years.at(-1)!.counts[kind] += 1;
      const run = ends.indexOf(Math.min(...ends));
      const w = Math.min(1.1, 0.034 + pages * 0.0044);
      this.spots.push({
        book: i,
        side: run % 2 ? 1 : -1,
        z: ends[run],
        y: PLINTH + Math.floor(run / 2) * ROW + BOARD,
        w,
        h: ROW - BOARD - 0.045 - hash(i * 3 + 1) * 0.04,
      });
      ends[run] += w + 0.004;
    });
    this.length = Math.max(...ends);
  }

  private dress() {
    const { gl } = this;
    const data: number[] = [];
    const add = (z: number, y: number, w: number, h: number, side: number, kind: number, seed: number, label: number) =>
      data.push(z, y, w, h, side, kind, seed, label);
    for (const spot of this.spots) {
      const layer = this.years.findLastIndex((year) => year.first <= spot.book);
      const label = spot.w > 0.05 ? layer * 256 + spot.book - this.years[layer].first : -1;
      add(spot.z, spot.y, spot.w, spot.h, spot.side, this.books[spot.book][3], hash(spot.book), label);
    }
    for (const side of [-1, 1]) {
      this.years.forEach((year, layer) => {
        for (let row = 0; row < ROWS; row += 1) {
          add(year.z, PLINTH + row * ROW + BOARD, SIGN, ROW - BOARD - 0.05, side, 4, 0, layer * 256 + YEAR_CELL);
        }
      });
      for (let row = 0; row <= ROWS; row += 1) add(-3, PLINTH + row * ROW, this.length + 3, BOARD, side, 5, 0, -1);
      add(-3, 0, this.length + 3, TOP, side, 6, 0, -1);
    }
    this.count = data.length / 8;

    const corners = FACES.flatMap((face, f) =>
      [0, 1, 2, 0, 2, 3].flatMap((corner) => [...face.slice(corner * 3, corner * 3 + 3), f]),
    );
    gl.bindVertexArray(this.shape);
    this.fill(corners);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    this.fill(data);
    for (const [slot, offset] of [[1, 0], [2, 16]]) {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, 32, offset);
      gl.vertexAttribDivisor(slot, 1);
    }
  }

  private fill(data: number[]) {
    const { gl } = this;
    const buffer = gl.createBuffer()!;
    this.buffers.push(buffer);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
  }

  letter(scale: number, titles: Record<string, string>) {
    const { gl } = this;
    const [cellWidth, cellHeight] = CELL.map((v) => Math.round(v * scale));
    const [w, h] = LAYER.map((v) => Math.round(v * scale));
    const tall = cellHeight * STRIP;
    const sheet = document.createElement("canvas");
    sheet.width = w;
    sheet.height = tall;
    const pen = sheet.getContext("2d", { willReadFrequently: true })!;
    const inks = new Uint8Array(w * tall);
    const styles = getComputedStyle(document.documentElement);
    const print = styles.getPropertyValue("--font-print");
    const ui = styles.getPropertyValue("--font-ui");
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.names);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 4, gl.R8, w, h, this.years.length);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.cell = [cellWidth / w, cellHeight / h];

    const write = (cell: number, lines: string[], size: number, family: string) => {
      const x = Math.round(((cell % COLUMNS) + 0.5) * cellWidth);
      const y = ((Math.floor(cell / COLUMNS) % STRIP) + 0.5) * cellHeight;
      pen.font = `600 ${size}px ${family}`;
      const widest = Math.max(...lines.map((line) => pen.measureText(line).width));
      const fits = Math.max(4, Math.min(8, Math.floor((8 * (CELL[0] - 8)) / widest)));
      const px = Math.round((size * scale * fits) / 8);
      pen.font = `600 ${px}px ${family}`;
      lines.forEach((line, i) => pen.fillText(line, x, Math.round(y + (i - (lines.length - 1) / 2) * px * 1.08)));
    };

    const strip = (layer: number, row: number) => {
      if (this.stopped) return;
      pen.fillStyle = "#000";
      pen.fillRect(0, 0, w, tall);
      pen.fillStyle = "#fff";
      const { year, first, counts } = this.years[layer];
      const total = counts.reduce((a, b) => a + b);
      for (let cell = row * COLUMNS; cell < Math.min(total, (row + STRIP) * COLUMNS); cell += 1) {
        const [name, citation] = this.books[first + cell];
        write(cell, (titles[citation] ?? spineTitle(name)).split("\n"), 27, print);
      }
      if (YEAR_CELL >= row * COLUMNS && YEAR_CELL < (row + STRIP) * COLUMNS) write(YEAR_CELL, [year], 62, ui);
      const { data } = pen.getImageData(0, 0, w, tall);
      for (let i = 0; i < inks.length; i += 1) inks[i] = data[i * 4];
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.names);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      const deep = Math.min(tall, h - row * cellHeight);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, row * cellHeight, layer, w, deep, 1, gl.RED, gl.UNSIGNED_BYTE, inks);
      if ((row + STRIP) * cellHeight < h) return this.later(() => strip(layer, row + STRIP));
      this.named = layer + 1;
      this.wake();
      if (this.named < this.years.length) return this.later(() => strip(this.named, 0));
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    };
    strip(0, 0);
  }

  private later(run: () => void) {
    this.labelling = setTimeout(run, 24);
  }

  resize(width: number, height: number, wordsEnd: number) {
    this.width = width;
    this.height = height;
    this.sharpen(Math.min(window.devicePixelRatio || 1, 2));
    const wide = width > 1000;
    const half = width / 2;
    const horizon = height * 0.8;
    const eye = wide ? 1 : 1.62;
    const edge = wide ? 100 : Math.min(wordsEnd + 14, horizon - 70);
    this.rest = { horizon, eye, aisle: ((TOP - eye) * half) / (horizon - edge) };
    this.stride = { horizon: height * 0.6, eye: 1.12, aisle: wide ? 0.95 : 0.62 };
    this.wake();
  }

  paint(paper: number[], floor: number[], night: boolean) {
    this.paper = paper;
    this.floor = floor;
    this.night = night ? 1 : 0;
    this.wake();
  }

  walk(walked: number, stepped: number) {
    this.walkedTo = walked;
    this.steppedTo = stepped;
    this.wake();
  }

  clear(words: Area | null, sign: Area | null) {
    const box = (area: Area | null) =>
      area ? [area.left + area.width / 2, area.top + area.height / 2, area.width / 2, area.height / 2] : [-9999, -9999, 0, 0];
    this.words = box(words);
    this.sign = box(sign);
    this.wake();
  }

  ripple() {
    if (this.still) return;
    const from = this.eyeZ() + 0.6;
    const oldest = this.waves.indexOf(Math.max(...this.waves.map((w) => (w < -50 ? Infinity : w))));
    this.waves[oldest] = from;
    this.wake();
  }

  point(at: { x: number; y: number } | null) {
    this.lookTo = at && !this.still ? { x: at.x / this.width - 0.5, y: at.y / this.height - 0.5 } : { x: 0, y: 0 };
    const found = at ? (this.at(at.x, at.y)?.book ?? -1) : -1;
    if (found !== this.hot.id) this.hot = { id: found, amount: 0, was: this.hot.id, wasAmount: this.hot.amount };
    this.wake();
  }

  at(x: number, y: number): Spot | undefined {
    const { horizon, aisle, eye } = this.lens;
    const focal = this.width * SPREAD;
    const across = (x - this.width / 2) / focal;
    const side = across < 0 ? -1 : 1;
    const reach = (side * aisle - this.look.x * 0.3) / across;
    if (!(reach > 0) || reach > 9) return undefined;
    const high = eye - this.look.y * 0.16 + ((horizon - y) / focal) * reach;
    const z = this.eyeZ() + reach;
    return this.spots.find(
      (s) => s.side === side && z >= s.z && z <= s.z + s.w && high >= s.y - 0.01 && high <= s.y + s.h + 0.02,
    );
  }

  pause(paused: boolean) {
    this.paused = paused;
    if (paused) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.last = 0;
    } else this.wake();
  }

  destroy() {
    this.stopped = true;
    this.pause(true);
    clearTimeout(this.labelling);
    const { gl } = this;
    gl.deleteTexture(this.names);
    gl.deleteVertexArray(this.shape);
    this.buffers.forEach((buffer) => gl.deleteBuffer(buffer));
    gl.deleteProgram(this.back.made);
    gl.deleteProgram(this.shelf.made);
  }

  private sharpen(ratio: number) {
    this.ratio = ratio;
    this.late = 0;
    this.canvas.width = Math.round(this.width * ratio);
    this.canvas.height = Math.round(this.height * ratio);
  }

  private eyeZ() {
    const arrive = this.intro < INTRO ? (1 - this.intro / INTRO) ** 3 * 0.9 : 0;
    const start = SIGN + 0.03 - 2 * SPREAD * this.rest.aisle;
    return start - arrive + this.walked * (this.length - END - start);
  }

  private wake() {
    if (!this.frame && !this.paused && !this.stopped) this.frame = requestAnimationFrame(this.draw);
  }

  private draw = (now: number) => {
    this.frame = 0;
    if (!this.linked && !this.link()) return;
    const passed = this.last ? (now - this.last) / 1000 : 0.016;
    const seconds = Math.min(0.05, passed);
    this.late = passed > SLOW ? this.late + 1 : Math.max(0, this.late - 1);
    if (this.late > 8 && this.ratio > 0.7) this.sharpen(this.ratio * 0.7);
    let busy = false;
    const ease = (from: number, to: number, speed: number, close = 0.0004) => {
      if (this.still || Math.abs(to - from) < close) return to;
      busy = true;
      return mix(from, to, 1 - Math.exp(-seconds * speed));
    };
    this.walked = ease(this.walked, this.walkedTo, 9, 0.00004);
    this.stepped = ease(this.stepped, this.steppedTo, 9);
    this.look = { x: ease(this.look.x, this.lookTo.x, 5), y: ease(this.look.y, this.lookTo.y, 5) };
    this.hot.amount = ease(this.hot.amount, this.hot.id < 0 ? 0 : 1, 14, 0.01);
    this.hot.wasAmount = ease(this.hot.wasAmount, 0, 12, 0.01);
    if (this.intro < INTRO) {
      this.intro += Math.min(0.3, passed);
      busy = true;
    }
    const z = this.eyeZ();
    this.waves = this.waves.map((wave) => {
      if (wave < -50) return wave;
      busy = true;
      return wave > z + 12 ? -99 : wave + seconds * WAVE_SPEED;
    });
    const t = smooth(this.stepped);
    this.lens = {
      horizon: mix(this.rest.horizon, this.stride.horizon, t),
      aisle: mix(this.rest.aisle, this.stride.aisle, t),
      eye: mix(this.rest.eye, this.stride.eye, t),
    };
    this.render(z);

    const year = Math.max(0, this.years.findLastIndex((y) => y.z <= z + 1.3));
    if (year !== this.year) {
      this.year = year;
      this.onYear(year);
    }
    this.last = busy ? now : 0;
    if (busy) this.wake();
  };

  private link() {
    const { gl } = this;
    const made = [this.back.made, this.shelf.made];
    const quiet = gl.getExtension("KHR_parallel_shader_compile");
    if (quiet && made.some((p) => !gl.getProgramParameter(p, quiet.COMPLETION_STATUS_KHR))) {
      this.wake();
      return false;
    }
    this.linked = made.every((p) => gl.getProgramParameter(p, gl.LINK_STATUS));
    if (!this.linked) {
      this.stopped = true;
      this.onFail();
    }
    return this.linked;
  }

  private render(z: number) {
    const { gl, width, height, ratio, lens } = this;
    const focal = width * SPREAD;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    for (const { made, at } of [this.back, this.shelf]) {
      gl.useProgram(made);
      gl.uniform3fv(at("u_paper"), this.paper);
      gl.uniform3fv(at("u_floor"), this.floor);
      gl.uniform4f(at("u_view"), width, height, lens.horizon, ratio);
      gl.uniform4fv(at("u_words"), this.words);
      gl.uniform4fv(at("u_sign"), this.sign);
      if (made === this.back.made) {
        gl.disable(gl.DEPTH_TEST);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.enable(gl.DEPTH_TEST);
      }
    }
    const { at } = this.shelf;
    gl.uniform3f(at("u_eye"), this.look.x * 0.3, lens.eye - this.look.y * 0.16, z);
    gl.uniform4f(at("u_lens"), (2 * focal) / width, (2 * focal) / height, 1 - (2 * lens.horizon) / height, lens.aisle);
    gl.uniform1f(at("u_intro"), this.intro);
    gl.uniform4f(at("u_hot"), this.hot.id, this.hot.amount, this.hot.was, this.hot.wasAmount);
    gl.uniform3fv(at("u_waves"), this.waves);
    gl.uniform1f(at("u_named"), this.named);
    gl.uniform2fv(at("u_cell"), this.cell);
    gl.uniform1f(at("u_night"), this.night);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.names);
    gl.uniform1i(at("u_names"), 0);
    gl.bindVertexArray(this.shape);
    for (const mirror of [-1, 1]) {
      gl.uniform1f(at("u_mirror"), mirror);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 24, this.count);
    }
  }
}
