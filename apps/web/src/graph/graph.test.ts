import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { startEngine, type Motion, type MotionFrame } from "../motion/engine";
import { FRAME_WINDOW_MS, IDLE_STOP_MS, LOW_CORES } from "../motion/policy";
import { EDGES, NODES } from "./data";
import { GRAPH_MAX_ALPHA, LAYER_DEPTH, PARALLAX_PX, startGraph, type Host } from "./graph";
import { orderedPosition } from "./scene";

// The real token file: the fake browser serves its values, so the graph reads what ships.
const tokenCss = readFileSync(new URL("../design/tokens.css", import.meta.url), "utf8");
const baseTokens = (name: string) =>
  tokenCss.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1].trim() ?? "";

// A just-enough browser for the real motion engine and the graph: a frame queue the test steps
// by hand, media queries it flips, and a canvas that records what is drawn. The page has no
// acts, as when the motion demo is switched off.
function fakeBrowser(
  opts: { reduced?: boolean; fine?: boolean; scroll?: number; cores?: number } = {},
) {
  const media = { reduced: opts.reduced ?? false, fine: opts.fine ?? true };
  const overrides: Record<string, string> = {};
  const schemeListeners: (() => void)[] = [];
  const listeners = new Map<string, ((e: never) => void)[]>();
  const on = (type: string, fn: (e: never) => void) =>
    listeners.set(type, [...(listeners.get(type) ?? []), fn]);
  let queued: ((t: number) => void) | null = null;
  const calls = {
    arcs: [] as [number, number][],
    lines: 0,
    frames: 0,
    draws: 0,
    strokes: 0,
    fills: 0,
  };
  const ctx = {
    setTransform() {},
    clearRect() {
      calls.arcs = [];
      calls.lines = 0;
      calls.strokes = 0;
      calls.fills = 0;
      calls.draws++;
    },
    beginPath() {},
    moveTo() {},
    lineTo() {
      calls.lines++;
    },
    stroke() {
      calls.strokes++;
    },
    fill() {
      calls.fills++;
    },
    arc(x: number, y: number) {
      calls.arcs.push([x, y]);
    },
    strokeStyle: "",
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
        addEventListener(_type: string, fn: () => void) {
          if (q.includes("color-scheme")) schemeListeners.push(fn);
        },
      };
    },
    getComputedStyle: () => ({
      getPropertyValue: (name: string) => overrides[name] ?? baseTokens(name),
    }),
    addEventListener: on,
    CSS: { supports: () => true },
    navigator: { hardwareConcurrency: opts.cores ?? 8, deviceMemory: 8 },
    location: { hash: "" },
    document: {
      hidden: false as boolean,
      documentElement: root,
      addEventListener: on,
      querySelectorAll: () => [],
      getElementById: () => null,
    },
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
    engineWin: win as unknown as Window & typeof globalThis,
    canvas,
    calls,
    step,
    fire,
    pending: () => queued !== null,
    ctx,
    overrides,
    switchScheme: () => schemeListeners.forEach((fn) => fn()),
    w: win,
  };
}

function start(b: ReturnType<typeof fakeBrowser>) {
  startGraph(b.canvas, startEngine(b.engineWin), b.win);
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
    start(b);
    const stoppedAt = runToRest(b);
    expect(b.pending()).toBe(false);
    expect(stoppedAt).toBeGreaterThanOrEqual(IDLE_STOP_MS);
    expect(stoppedAt).toBeLessThan(IDLE_STOP_MS + 100);
    const frames = b.calls.frames;
    expect(frames).toBeGreaterThan(10);
    expect(b.calls.frames).toBe(frames);
  });

  it("wakes on scroll and rests again", () => {
    const b = fakeBrowser();
    start(b);
    const first = runToRest(b);
    b.w.scrollY = 1000;
    b.fire("scroll");
    expect(b.pending()).toBe(true);
    const second = runToRest(b, first);
    expect(second - first).toBeGreaterThanOrEqual(IDLE_STOP_MS);
    expect(b.pending()).toBe(false);
  });

  it("draws the ordered graph once scrolled to the end", () => {
    const b = fakeBrowser({ scroll: 2000 });
    start(b);
    runToRest(b);
    expect(b.calls.lines).toBeGreaterThan(0);
  });

  it("paints each layer with one stroke and one fill, so overlaps inside a layer do not stack", () => {
    const b = fakeBrowser({ scroll: 2000 });
    start(b);
    runToRest(b);
    expect(b.calls.lines).toBeGreaterThan(1);
    expect(b.calls.arcs.length).toBeGreaterThan(1);
    expect(b.calls.strokes).toBe(1);
    expect(b.calls.fills).toBe(1);
  });

  it("draws loose nodes and no paths at the top of the page", () => {
    const b = fakeBrowser({ scroll: 0 });
    start(b);
    runToRest(b);
    expect(b.calls.lines).toBe(0);
    expect(b.calls.arcs.length).toBeGreaterThan(0);
  });
});

describe("a hidden tab", () => {
  const hide = (b: ReturnType<typeof fakeBrowser>, hidden: boolean) => {
    b.w.document.hidden = hidden;
    b.fire("visibilitychange");
  };

  it("stops the loop when the tab is hidden and starts it again when shown", () => {
    const b = fakeBrowser();
    start(b);
    b.step(16);
    expect(b.pending()).toBe(true);
    hide(b, true);
    expect(b.pending()).toBe(false);
    hide(b, false);
    expect(b.pending()).toBe(true);
  });

  it("requests no frame for a scroll or pointer while hidden", () => {
    const b = fakeBrowser();
    start(b);
    hide(b, true);
    const frames = b.calls.frames;
    b.fire("scroll");
    b.fire("pointermove", { pointerType: "mouse", clientX: 10, clientY: 10 });
    expect(b.pending()).toBe(false);
    expect(b.calls.frames).toBe(frames);
  });

  it("does not draw the reduced graph while hidden", () => {
    const b = fakeBrowser({ reduced: true });
    start(b);
    const draws = b.calls.draws;
    hide(b, true);
    expect(b.calls.draws).toBe(draws);
  });
});

// AC4: the reduced graph is the whole ordered graph: every access path stroked in full and every
// node at its ordered position (the canvas is 1000 x 1000 at ratio 1, with no parallax).
function expectCompleteOrderedDraw(b: ReturnType<typeof fakeBrowser>) {
  expect(b.calls.lines).toBe(EDGES.length);
  expect(b.calls.arcs).toHaveLength(NODES.length);
  NODES.forEach((node, i) => {
    const at = orderedPosition(node);
    expect(b.calls.arcs[i][0]).toBeCloseTo(at.x * 1000, 6);
    expect(b.calls.arcs[i][1]).toBeCloseTo(at.y * 1000, 6);
  });
}

describe("the reduced variant", () => {
  it("draws the complete graph once and never requests a frame", () => {
    const b = fakeBrowser({ reduced: true });
    start(b);
    expect(b.calls.frames).toBe(0);
    expectCompleteOrderedDraw(b);
    b.fire("scroll");
    b.fire("pointermove", { pointerType: "mouse", clientX: 10, clientY: 10 });
    expect(b.calls.frames).toBe(0);
    expectCompleteOrderedDraw(b);
  });

  it("is chosen on a low-power device even with no acts on the page", () => {
    const b = fakeBrowser({ cores: LOW_CORES });
    start(b);
    expect(b.w.document.documentElement.dataset.motion).toBe("reduced");
    expect(b.calls.frames).toBe(0);
    expectCompleteOrderedDraw(b);
  });

  it("follows the engine when slow frames drop the page to reduced", () => {
    const b = fakeBrowser();
    start(b);
    let t = 0;
    while (b.pending() && t < FRAME_WINDOW_MS * 3) b.step((t += 40));
    expect(b.w.document.documentElement.dataset.motion).toBe("reduced");
    expect(b.pending()).toBe(false);
    expectCompleteOrderedDraw(b);
    b.fire("scroll");
    expect(b.pending()).toBe(false);
  });

  it("redraws in the new ink when the colour scheme changes, with no loop", () => {
    const b = fakeBrowser({ reduced: true });
    start(b);
    const draws = b.calls.draws;
    b.overrides["--text"] = "#123456";
    b.switchScheme();
    expect(b.calls.draws).toBe(draws + 1);
    expect(b.ctx.strokeStyle).toBe("#123456");
    expect(b.calls.frames).toBe(0);
  });
});

describe("the full variant on a colour scheme change", () => {
  it("wakes the loop, which draws in the new ink", () => {
    const b = fakeBrowser();
    start(b);
    runToRest(b);
    b.overrides["--text"] = "#654321";
    b.switchScheme();
    expect(b.pending()).toBe(true);
    runToRest(b, 5000);
    expect(b.ctx.strokeStyle).toBe("#654321");
  });
});

describe("the engine's progress", () => {
  it("is the only thing that draws the graph: no frame loop or scroll reading of its own", () => {
    const b = fakeBrowser({ scroll: 2000 });
    const frames: ((frame: MotionFrame) => void)[] = [];
    const motion: Motion = {
      onFrame: (fn) => frames.push(fn),
      onVariant: (fn) => fn("full"),
      wake() {},
    };
    startGraph(b.canvas, motion, b.win);
    b.fire("scroll");
    expect(b.calls.frames).toBe(0);
    expect(b.calls.draws).toBe(0);
    // Progress 0 at rest is the loose top-of-page graph, whatever the window's scroll says.
    frames.forEach((fn) => fn({ now: 5000, dt: 16, progress: 0, idle: IDLE_STOP_MS + 1 }));
    expect(b.calls.draws).toBe(1);
    expect(b.calls.lines).toBe(0);
    frames.forEach((fn) => fn({ now: 5016, dt: 16, progress: 1, idle: IDLE_STOP_MS + 1 }));
    expect(b.calls.lines).toBeGreaterThan(0);
  });
});

describe("pointer parallax", () => {
  // How far each node moved, in x and y, after the pointer settles at the given spot.
  const shifts = (pointer: object, fine: boolean) => {
    const b = fakeBrowser({ fine });
    start(b);
    runToRest(b);
    const before = b.calls.arcs.map(([x, y]) => [x, y]);
    b.fire("pointermove", pointer);
    runToRest(b, 5000);
    return b.calls.arcs.map(([x, y], i) => [x - before[i][0], y - before[i][1]]);
  };
  const largest = (moves: number[][]) => Math.max(...moves.flat().map(Math.abs));

  it("shifts the graph a few pixels on a fine pointer, and no node more than PARALLAX_PX", () => {
    const moves = shifts({ pointerType: "mouse", clientX: 1000, clientY: 1000 }, true);
    expect(moves).toHaveLength(NODES.length);
    expect(largest(moves)).toBeGreaterThan(0.5);
    // Every node, on every layer, at the screen corner where the shift is greatest.
    for (const [dx, dy] of moves) {
      expect(Math.abs(dx)).toBeLessThanOrEqual(PARALLAX_PX + 1e-6);
      expect(Math.abs(dy)).toBeLessThanOrEqual(PARALLAX_PX + 1e-6);
    }
    expect(Math.max(...LAYER_DEPTH)).toBeLessThanOrEqual(1);
  });

  it("moves deeper layers more than shallower ones", () => {
    const moves = shifts({ pointerType: "mouse", clientX: 1000, clientY: 1000 }, true);
    const first = NODES.findIndex((n) => n.layer === "Principals");
    const last = NODES.findIndex((n) => n.layer === "Datasets");
    expect(Math.abs(moves[last][0])).toBeGreaterThan(Math.abs(moves[first][0]));
  });

  it("does nothing for a touch pointer", () => {
    expect(largest(shifts({ pointerType: "touch", clientX: 1000, clientY: 500 }, true))).toBe(0);
  });

  it("does nothing for a pen", () => {
    expect(largest(shifts({ pointerType: "pen", clientX: 1000, clientY: 500 }, true))).toBe(0);
  });

  it("does nothing when the primary pointer is coarse or cannot hover", () => {
    expect(largest(shifts({ pointerType: "mouse", clientX: 1000, clientY: 500 }, false))).toBe(0);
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
      // Each layer is painted once, so a pixel takes at most one edge coat (text colour) under
      // one node coat (accent colour). Judge every combination of the two.
      const bg = rgb(get("bg"));
      const edge = mix(rgb(get("text")), bg, GRAPH_MAX_ALPHA);
      const node = (under: number[]) => mix(rgb(get("accent")), under, GRAPH_MAX_ALPHA);
      const pixels = { edge, node: node(bg), "node over edge": node(edge) };
      for (const [where, pixel] of Object.entries(pixels)) {
        for (const text of ["text", "muted", "accent"]) {
          expect(contrast(rgb(get(text)), pixel), `${text} over ${where}`).toBeGreaterThanOrEqual(
            4.5,
          );
        }
      }
    });
  }
});
