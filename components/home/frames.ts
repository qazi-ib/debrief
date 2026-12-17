// The walk down the aisle: still frames cut from walk.mp4, drawn on a canvas by
// scroll position. Scrubbing the video itself stutters on iPhones.
//
// - Laptops: 96 frames, 1280 x 720 WebP, about 3.3 MB (public/room/walk/d).
// - Phones and tall screens: 64 frames cropped to the middle, 540 x 720, about
//   0.9 MB (public/room/walk/m).
// Frame 0 is the judge's seat (the same view as the first screen); the last
// frame is only blackboard. Between two frames the painter blends them, so 24
// frames a second read as smooth.

export type FrameSet = { base: string; count: number; w: number; h: number };

export const WIDE_SET: FrameSet = { base: "/room/walk/d/", count: 96, w: 1280, h: 720 };
export const TALL_SET: FrameSet = { base: "/room/walk/m/", count: 64, w: 540, h: 720 };

export function frameUrl(set: FrameSet, i: number) {
  return `${set.base}${String(i).padStart(2, "0")}.webp`;
}

// Loaded and decoded frames, shared by the opening and the walk.
const ready = new Map<string, HTMLImageElement>();
const loading = new Map<string, Promise<HTMLImageElement | null>>();

export function loadFrame(set: FrameSet, i: number, high = false) {
  const url = frameUrl(set, i);
  const done = ready.get(url);
  if (done) return Promise.resolve(done);
  const busy = loading.get(url);
  if (busy) return busy;
  const img = new Image();
  img.decoding = "async";
  if ("fetchPriority" in img) img.fetchPriority = high ? "high" : "low";
  img.src = url;
  const p = img
    .decode()
    .then(() => {
      ready.set(url, img);
      return img;
    })
    .catch(() => null)
    .finally(() => loading.delete(url));
  loading.set(url, p);
  return p;
}

export function getFrame(set: FrameSet, i: number) {
  return ready.get(frameUrl(set, i));
}

// Last and first frames, then every 8th, every 4th, every 2nd, then the rest,
// so a coarse walk works early and fills in.
export function loadOrder(count: number) {
  const out: number[] = [count - 1, 0];
  const seen = new Set(out);
  for (const step of [8, 4, 2, 1]) {
    for (let i = 0; i < count; i += step) {
      if (!seen.has(i)) {
        seen.add(i);
        out.push(i);
      }
    }
  }
  return out;
}

// The frames the opening needs to pull back down the aisle: the last frame and
// every 4th one. The painter blends between them.
export function openingFrames(set: FrameSet) {
  const out = [set.count - 1];
  for (let i = 0; i < set.count - 1; i += 4) out.push(i);
  return out;
}

// Loads the given frames a few at a time. Resolves when all have settled.
export async function loadFrames(
  set: FrameSet,
  indices: number[],
  high = false,
  lanes = 6,
  onEach?: (i: number) => void,
  stop?: () => boolean,
) {
  let next = 0;
  const lane = async () => {
    while (next < indices.length && !stop?.()) {
      const i = indices[next++];
      if (await loadFrame(set, i, high)) onEach?.(i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(lanes, indices.length) }, lane));
}

// Draws a frame (fractional: it blends the two around it) to cover the canvas,
// centred, like object-fit: cover. zoom matches the first screen's photo,
// which is shown slightly larger than its frame.
export class Painter {
  private ctx: CanvasRenderingContext2D | null;
  private last = -1;
  private pos = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private set: FrameSet,
    private zoom = 1,
  ) {
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.resize();
  }

  resize() {
    // No sharper than the frames themselves: the canvas never needs more
    // pixels than 1.5 per screen pixel.
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.last = -1;
  }

  // Draw the current frame again (after a resize, or once more frames loaded)
  redraw() {
    this.last = -1;
    this.draw(this.pos);
  }

  private nearest(i: number) {
    const max = this.set.count - 1;
    for (let d = 0; d <= max; d++) {
      const a = getFrame(this.set, Math.max(0, i - d));
      if (a) return a;
      const b = getFrame(this.set, Math.min(max, i + d));
      if (b) return b;
    }
    return undefined;
  }

  draw(pos: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const max = this.set.count - 1;
    const p = Math.min(max, Math.max(0, pos));
    this.pos = p;
    // Skip a redraw that would look the same
    const key = Math.round(p * 16) / 16;
    if (key === this.last) return;

    const lo = Math.floor(p);
    const hi = Math.min(max, lo + 1);
    const t = p - lo;
    const exact = getFrame(this.set, lo);
    const a = exact ?? this.nearest(Math.round(p));
    if (!a) return;
    // A stand-in frame is drawn again once the real one has loaded
    this.last = exact ? key : -1;

    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const s = Math.max(cw / this.set.w, ch / this.set.h) * this.zoom;
    const dw = this.set.w * s;
    const dh = this.set.h * s;
    const dx = (cw - dw) / 2;
    const dy = (ch - dh) / 2;

    ctx.globalAlpha = 1;
    ctx.drawImage(a, dx, dy, dw, dh);
    // Until a frame is on it, the canvas is blank: the page keeps it hidden
    // (data-drawn) so nothing dark shows through
    if (!("drawn" in this.canvas.dataset)) this.canvas.dataset.drawn = "";
    const b = t > 0.04 && hi !== lo ? getFrame(this.set, hi) : undefined;
    if (b && exact) {
      ctx.globalAlpha = t;
      ctx.drawImage(b, dx, dy, dw, dh);
      ctx.globalAlpha = 1;
    }
  }
}

// How much bigger the blackboard looks in each frame than in frame 0,
// measured from walk.mp4 (by its 240 source frames). The opening shrinks
// DEBRIEF with the board using this.
const BOARD_ZOOM: [number, number][] = [
  [0, 1],
  [60, 1.09],
  [100, 1.24],
  [120, 1.37],
  [140, 1.66],
  [160, 2.19],
  [175, 2.79],
  [185, 3.35],
  [205, 4.9],
  [220, 5.9],
  [239, 7],
];

export function boardZoom(set: FrameSet, pos: number) {
  const src = (pos / (set.count - 1)) * 239;
  for (let k = 1; k < BOARD_ZOOM.length; k++) {
    const [x1, y1] = BOARD_ZOOM[k];
    if (src <= x1) {
      const [x0, y0] = BOARD_ZOOM[k - 1];
      return y0 + ((src - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return BOARD_ZOOM[BOARD_ZOOM.length - 1][1];
}

// Where the middle of the blackboard is, top to bottom, in each frame (in the
// frames' 720 px height), measured from walk.mp4. Steady until the last
// stretch, where the board grows past the edges and fills the frame.
const BOARD_Y: [number, number][] = [
  [0, 189],
  [120, 193],
  [160, 196],
  [175, 205],
  [185, 230],
  [195, 262],
  [205, 300],
  [220, 337],
  [239, 360],
];

export function boardY(set: FrameSet, pos: number) {
  const src = (pos / (set.count - 1)) * 239;
  for (let k = 1; k < BOARD_Y.length; k++) {
    const [x1, y1] = BOARD_Y[k];
    if (src <= x1) {
      const [x0, y0] = BOARD_Y[k - 1];
      return y0 + ((src - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return BOARD_Y[BOARD_Y.length - 1][1];
}
