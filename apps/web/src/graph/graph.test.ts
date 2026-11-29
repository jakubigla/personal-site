import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { GRAPH_MAX_ALPHA, PARALLAX_PX, REST_MS, startGraph, type Host } from "./graph";

// A just-enough browser: a frame queue the test steps by hand, media queries it flips, and a
// canvas that records what is drawn.
function fakeBrowser(opts: { reduced?: boolean; fine?: boolean; scroll?: number } = {}) {
  const media = { reduced: opts.reduced ?? false, fine: opts.fine ?? true };
  const listeners = new Map<string, ((e: never) => void)[]>();
  const on = (type: string, fn: (e: never) => void) =>
    listeners.set(type, [...(listeners.get(type) ?? []), fn]);
  let queued: ((t: number) => void) | null = null;
  const calls = { arcs: [] as [number, number][], lines: 0, frames: 0 };
  const ctx = {
    setTransform() {},
    clearRect() {
      calls.arcs = [];
      calls.lines = 0;
    },
    beginPath() {},
    moveTo() {},
    lineTo() {
      calls.lines++;
    },
    stroke() {},
    fill() {},
    arc(x: number, y: number) {
      calls.arcs.push([x, y]);
    },
  };
  const canvas = { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement;
  const root = {
    dataset: {} as Record<string, string>,
    scrollHeight: 3000,
  };
  const win = {
    innerWidth: 1000,
    innerHeight: 1000,
    scrollY: opts.scroll ?? 0,
    devicePixelRatio: 1,
    requestAnimationFrame(cb: (t: number) => void) {
      calls.frames++;
      queued = cb;
      return 1;
    },
    cancelAnimationFrame() {
      queued = null;
    },
    matchMedia(q: string) {
      return {
        get matches() {
          return q.includes("reduce") ? media.reduced : media.fine;
        },
        addEventListener() {},
      };
    },
    getComputedStyle: () => ({ getPropertyValue: () => "#888888" }),
    addEventListener: on,
    MutationObserver: class {
      observe() {}
    },
    document: { hidden: false, documentElement: root, addEventListener: on },
  };
  const step = (t: number) => {
    const cb = queued;
    queued = null;
    cb?.(t);
  };
  const fire = (type: string, event: object = {}) =>
    listeners.get(type)?.forEach((fn) => fn(event as never));
  return {
    win: win as unknown as Host,
    canvas,
    calls,
    step,
    fire,
    pending: () => queued !== null,
    w: win,
  };
}

// Runs frames every 16 ms until the loop stops or the limit passes; returns the time it stopped.
function runToRest(b: ReturnType<typeof fakeBrowser>, from = 0, limit = 10_000) {
  let t = from;
  while (b.pending() && t < from + limit) b.step((t += 16));
  return t;
}

describe("the frame loop", () => {
  it("comes to rest about 2 s after the last input and then requests no more frames", () => {
    const b = fakeBrowser();
    startGraph(b.canvas, b.win);
    const stoppedAt = runToRest(b);
    expect(b.pending()).toBe(false);
    expect(stoppedAt).toBeGreaterThanOrEqual(REST_MS);
    expect(stoppedAt).toBeLessThan(REST_MS + 100);
    const frames = b.calls.frames;
    expect(frames).toBeGreaterThan(10);
    expect(b.calls.frames).toBe(frames);
  });

  it("wakes on scroll and rests again", () => {
    const b = fakeBrowser();
    startGraph(b.canvas, b.win);
    const first = runToRest(b);
    b.w.scrollY = 1000;
    b.fire("scroll");
    expect(b.pending()).toBe(true);
    const second = runToRest(b, first);
    expect(second - first).toBeGreaterThanOrEqual(REST_MS);
    expect(b.pending()).toBe(false);
  });

  it("draws the ordered graph once scrolled to the end", () => {
    const b = fakeBrowser({ scroll: 2000 });
    startGraph(b.canvas, b.win);
    runToRest(b);
    expect(b.calls.lines).toBeGreaterThan(0);
  });

  it("draws loose nodes and no paths at the top of the page", () => {
    const b = fakeBrowser({ scroll: 0 });
    startGraph(b.canvas, b.win);
    runToRest(b);
    expect(b.calls.lines).toBe(0);
    expect(b.calls.arcs.length).toBeGreaterThan(0);
  });
});

describe("the reduced variant", () => {
  it("draws the complete graph once and never requests a frame", () => {
    const b = fakeBrowser({ reduced: true });
    startGraph(b.canvas, b.win);
    expect(b.calls.frames).toBe(0);
    expect(b.calls.lines).toBeGreaterThan(0);
    b.fire("scroll");
    b.fire("pointermove", { pointerType: "mouse", clientX: 10, clientY: 10 });
    expect(b.calls.frames).toBe(0);
  });

  it("follows the engine when it drops the page to reduced", () => {
    const b = fakeBrowser();
    b.w.document.documentElement.dataset.motion = "reduced";
    startGraph(b.canvas, b.win);
    expect(b.calls.frames).toBe(0);
    expect(b.calls.lines).toBeGreaterThan(0);
  });
});

describe("pointer parallax", () => {
  const restingX = (pointer: object, fine: boolean) => {
    const b = fakeBrowser({ fine });
    startGraph(b.canvas, b.win);
    runToRest(b);
    const before = b.calls.arcs[0][0];
    b.fire("pointermove", pointer);
    const stopped = runToRest(b, 5000);
    expect(stopped).toBeGreaterThan(0);
    return b.calls.arcs[0][0] - before;
  };

  it("shifts the graph a few pixels on a fine pointer", () => {
    const moved = restingX({ pointerType: "mouse", clientX: 1000, clientY: 500 }, true);
    expect(moved).toBeGreaterThan(0.5);
    expect(moved).toBeLessThanOrEqual(PARALLAX_PX * 2);
  });

  it("does nothing for a touch pointer", () => {
    expect(restingX({ pointerType: "touch", clientX: 1000, clientY: 500 }, true)).toBe(0);
  });

  it("does nothing when the primary pointer is coarse", () => {
    expect(restingX({ pointerType: "mouse", clientX: 1000, clientY: 500 }, false)).toBe(0);
  });
});

// WCAG 2.2 relative luminance and contrast, for text over the faintest-to-strongest graph.
const channel = (c: number) => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (c: number[]) =>
  0.2126 * channel(c[0]) + 0.7152 * channel(c[1]) + 0.0722 * channel(c[2]);
const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const mix = (over: number[], under: number[], alpha: number) =>
  over.map((c, i) => c * alpha + under[i] * (1 - alpha));

const tokens = readFileSync(new URL("../design/tokens.css", import.meta.url), "utf8");
const [dark, light] = [
  tokens.split("@media (prefers-color-scheme: light)")[0],
  tokens.split("@media (prefers-color-scheme: light)")[1],
];
const token = (block: string, name: string, fallback: string) =>
  block.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1] ?? fallback;

describe("text over the graph", () => {
  beforeEach(() => undefined);
  for (const [theme, block] of [
    ["dark", dark],
    ["light", light],
  ] as const) {
    it(`keeps WCAG 2.2 AA contrast in the ${theme} theme`, () => {
      const get = (n: string) => token(block, n, token(dark, n, "#000000"));
      // Two strokes crossing stack their alpha, so judge the doubled coverage in the graph's own colours.
      const stacked = 1 - (1 - GRAPH_MAX_ALPHA) ** 2;
      for (const ink of [get("text"), get("accent")]) {
        const worst = mix(rgb(ink), rgb(get("bg")), stacked);
        for (const text of ["text", "muted", "accent"]) {
          expect(contrast(rgb(get(text)), worst), `${text} over ${ink}`).toBeGreaterThanOrEqual(
            4.5,
          );
        }
      }
    });
  }
});
