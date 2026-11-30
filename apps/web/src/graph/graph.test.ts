import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { startEngine, type Motion, type MotionFrame } from "../motion/engine";
import { FRAME_WINDOW_MS, IDLE_STOP_MS, LOW_CORES } from "../motion/policy";
import { AREAS, EDGES, NODES, type GraphNode } from "./data";
import {
  GRAPH_MAX_ALPHA,
  GRAPH_OPEN_ALPHA,
  GRAPH_STRONG_ALPHA,
  LAYER_DEPTH,
  PARALLAX_PX,
  startGraph,
  type AreaLabel,
  type Box,
  type Host,
} from "./graph";
import { parseCurve } from "./ease";
import { buildScene, orderedPosition } from "./scene";

// The real token file: the fake browser serves its values, so the graph reads what ships.
const tokenCss = readFileSync(new URL("../design/tokens.css", import.meta.url), "utf8");
const baseTokens = (name: string) =>
  tokenCss.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1].trim() ?? "";

// A just-enough browser for the real motion engine and the graph: a frame queue the test steps
// by hand, media queries it flips, and a canvas that records what is drawn. The page has no
// acts, as when the motion demo is switched off.
function fakeBrowser(
  opts: {
    reduced?: boolean;
    fine?: boolean;
    hover?: boolean;
    scroll?: number;
    cores?: number;
    // The closing section's box, when the page has one; its hash is "#contact".
    closing?: { top: number; height: number };
    hash?: string;
  } = {},
) {
  const media = {
    reduced: opts.reduced ?? false,
    fine: opts.fine ?? true,
    hover: opts.hover ?? true,
  };
  const overrides: Record<string, string> = {};
  const schemeListeners: (() => void)[] = [];
  const listeners = new Map<string, ((e: never) => void)[]>();
  const on = (type: string, fn: (e: never) => void) =>
    listeners.set(type, [...(listeners.get(type) ?? []), fn]);
  let queued: ((t: number) => void) | null = null;
  const calls = {
    arcs: [] as [number, number][],
    lines: 0,
    // Each access path as drawn: where it starts and where it ends.
    segments: [] as { from: [number, number]; to: [number, number] }[],
    frames: 0,
    labels: [] as string[],
    strokeColours: [] as string[],
    strokeAlphas: [] as number[],
    draws: 0,
    strokes: 0,
    fills: 0,
    // Every mark in the order it is made, with the alpha and compositing it is made with.
    marks: [] as { mark: string; alpha: number; composite: string }[],
    erased: [] as [number, number, number, number][],
  };
  let pen: [number, number] = [0, 0];
  const closingRect = opts.closing ?? { top: 5000, height: 100 };
  const closing = opts.closing
    ? {
        getBoundingClientRect: () => ({ ...closingRect }),
        // A hash navigation brings the section to the bottom of the window, as the page's end does.
        scrollIntoView: () => (closingRect.top = 1000 - closingRect.height),
      }
    : null;
  const ctx = {
    setTransform() {},
    clearRect() {
      calls.arcs = [];
      calls.lines = 0;
      calls.segments = [];
      calls.labels = [];
      calls.strokeColours = [];
      calls.strokeAlphas = [];
      calls.strokes = 0;
      calls.fills = 0;
      calls.marks = [];
      calls.erased = [];
      calls.draws++;
    },
    beginPath() {},
    moveTo(x: number, y: number) {
      pen = [x, y];
    },
    lineTo(x: number, y: number) {
      calls.lines++;
      calls.segments.push({ from: pen, to: [x, y] });
    },
    stroke() {
      mark("stroke");
      calls.strokes++;
      calls.strokeColours.push(ctx.strokeStyle);
      calls.strokeAlphas.push(ctx.globalAlpha);
    },
    fill() {
      mark("fill");
      calls.fills++;
    },
    fillRect(x: number, y: number, w: number, h: number) {
      mark("rect");
      calls.erased.push([x, y, w, h]);
    },
    arc(x: number, y: number) {
      calls.arcs.push([x, y]);
    },
    strokeStyle: "",
    globalAlpha: 1,
    lineWidth: 1,
    fillStyle: "",
    font: "",
    textAlign: "",
    shadowColor: "",
    shadowBlur: 0,
    globalCompositeOperation: "source-over",
    fillText(text: string) {
      mark("text");
      calls.labels.push(text);
    },
  };
  const mark = (name: string) =>
    calls.marks.push({
      mark: name,
      alpha: ctx.globalAlpha,
      composite: ctx.globalCompositeOperation,
    });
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
          if (q.includes("reduce")) return media.reduced;
          if (q.includes("color-scheme")) return false;
          // Each clause of a pointer query is its own flag, so dropping one is seen.
          return (
            (!q.includes("pointer: fine") || media.fine) &&
            (!q.includes("hover: hover") || media.hover)
          );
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
    location: { hash: opts.hash ?? "" },
    document: {
      hidden: false as boolean,
      documentElement: root,
      addEventListener: on,
      querySelectorAll: () => [],
      querySelector: (selector: string) => (selector === "[data-settle]" ? closing : null),
      getElementById: (id: string) => (id === "contact" ? closing : null),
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
    closingRect,
    root,
  };
}

const LABELS = [
  { id: "governance", label: "Label one" },
  { id: "iac", label: "Label two" },
] as const;

function start(b: ReturnType<typeof fakeBrowser>) {
  return startGraph(b.canvas, startEngine(b.engineWin), b.win, LABELS);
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

  it("keeps running, one frame at a time, while a listener wakes it on every frame", () => {
    const b = fakeBrowser();
    const motion = startEngine(b.engineWin);
    motion.onFrame(() => motion.wake());
    let stepped = 0;
    for (let t = 16; t < IDLE_STOP_MS * 2; t += 16) {
      const before = b.calls.frames;
      b.step(t);
      stepped++;
      // Exactly one frame is asked for after each one, or the loop would double every frame.
      expect(b.calls.frames - before).toBe(1);
    }
    expect(b.pending()).toBe(true);
    expect(stepped).toBeGreaterThan(IDLE_STOP_MS / 16);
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

  it("draws loose nodes joined by the thin loose edges at the top of the page", () => {
    const b = fakeBrowser({ scroll: 0 });
    start(b);
    runToRest(b);
    expect(b.calls.lines).toBe(EDGES.length);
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
  // Every path runs the whole way: from its first node's ordered position to its second's.
  const ordered = (id: string) => orderedPosition(NODES.find((n) => n.id === id) as GraphNode);
  EDGES.forEach((edge, i) => {
    const [from, to] = [ordered(edge.from), ordered(edge.to)];
    const seg = b.calls.segments[i];
    expect(seg.from[0]).toBeCloseTo(from.x * 1000, 6);
    expect(seg.from[1]).toBeCloseTo(from.y * 1000, 6);
    expect(seg.to[0]).toBeCloseTo(to.x * 1000, 6);
    expect(seg.to[1]).toBeCloseTo(to.y * 1000, 6);
  });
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
    b.overrides["--muted"] = "#123456";
    b.switchScheme();
    expect(b.calls.draws).toBe(draws + 1);
    expect(b.ctx.fillStyle).toBe("#123456");
    expect(b.calls.frames).toBe(0);
  });
});

describe("the full variant on a colour scheme change", () => {
  it("wakes the loop, which draws in the new ink", () => {
    const b = fakeBrowser({ scroll: 2000 });
    start(b);
    runToRest(b);
    b.overrides["--muted"] = "#654321";
    b.switchScheme();
    expect(b.pending()).toBe(true);
    runToRest(b, 5000);
    expect(b.ctx.fillStyle).toBe("#654321");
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
    frames.forEach((fn) =>
      fn({ now: 5000, dt: 16, progress: 0, idle: IDLE_STOP_MS + 1, settle: 0 }),
    );
    expect(b.calls.draws).toBe(1);
    // The loose web: every edge as a thin line, before any access path is drawn.
    expect(b.calls.lines).toBe(EDGES.length);
    frames.forEach((fn) =>
      fn({ now: 5016, dt: 16, progress: 1, idle: IDLE_STOP_MS + 1, settle: 0 }),
    );
    expect(b.calls.lines).toBeGreaterThan(0);
  });
});

describe("the motion tokens", () => {
  // One frame at progress 1 after a stretch at progress 0, with the tokens the page serves
  // overridden; returns how many access paths that frame draws.
  const pathsAfterOneFrame = (overrides: Record<string, string>) => {
    const b = fakeBrowser();
    Object.assign(b.overrides, overrides);
    const frames: ((frame: MotionFrame) => void)[] = [];
    const motion: Motion = {
      onFrame: (fn) => frames.push(fn),
      onVariant: (fn) => fn("full"),
      wake() {},
    };
    startGraph(b.canvas, motion, b.win);
    // The first frame lands where the page is; the one after it has to travel.
    frames.forEach((fn) => fn({ now: 4984, dt: 0, progress: 0, idle: 0, settle: 0 }));
    frames.forEach((fn) => fn({ now: 5000, dt: 16, progress: 1, idle: 0, settle: 0 }));
    return { lines: b.calls.lines, colours: b.calls.strokeColours };
  };

  it("takes the follow time from --duration-follow: none means one frame lands on the target", () => {
    const frame = pathsAfterOneFrame({ "--duration-follow": "0ms" });
    expect(frame.lines).toBe(EDGES.length);
    // Every path is drawn and lit in the accent colour, with no loose web left.
    expect(frame.colours).toEqual([baseTokens("--accent")]);
  });

  it("takes the follow time from --duration-follow: a long one barely moves in one frame", () => {
    // Still near the top: only the loose web in ink shows, no path is lit.
    const frame = pathsAfterOneFrame({ "--duration-follow": "100000ms" });
    expect(frame.colours).toEqual([baseTokens("--text")]);
  });

  it("passes the --ease-standard curve to the scene", () => {
    const curve = "cubic-bezier(0.8, 0, 0.9, 0.2)";
    const b = fakeBrowser();
    b.overrides["--duration-follow"] = "0ms";
    b.overrides["--ease-standard"] = curve;
    const frames: ((frame: MotionFrame) => void)[] = [];
    const motion: Motion = {
      onFrame: (fn) => frames.push(fn),
      onVariant: (fn) => fn("full"),
      wake() {},
    };
    startGraph(b.canvas, motion, b.win);
    frames.forEach((fn) => fn({ now: 4984, dt: 0, progress: 0, idle: 0, settle: 0 }));
    frames.forEach((fn) => fn({ now: 5000, dt: 16, progress: 0.5, idle: 0, settle: 0 }));
    const expected = buildScene(0.5, 5000, 1, parseCurve(curve));
    const linear = buildScene(0.5, 5000, 1);
    expect(b.calls.arcs).toHaveLength(NODES.length);
    expected.nodes.forEach((n, i) => {
      expect(b.calls.arcs[i][0]).toBeCloseTo(n.x * 1000, 6);
      expect(b.calls.arcs[i][1]).toBeCloseTo(n.y * 1000, 6);
    });
    // The curve really bends the move: the same frame with no easing lands elsewhere.
    expect(Math.abs(linear.nodes[0].y - expected.nodes[0].y)).toBeGreaterThan(0.01);
  });
});

describe("pointer parallax", () => {
  // How far each node moved, in x and y, after the pointer settles at the given spot.
  const shifts = (pointer: object, fine: boolean, hover = true) => {
    const b = fakeBrowser({ fine, hover });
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

  it("does nothing when the primary pointer is coarse", () => {
    expect(largest(shifts({ pointerType: "mouse", clientX: 1000, clientY: 500 }, false))).toBe(0);
  });

  it("does nothing for a fine pointer that cannot hover", () => {
    expect(
      largest(shifts({ pointerType: "mouse", clientX: 1000, clientY: 500 }, true, false)),
    ).toBe(0);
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
    it(`shows the labels and a lit part at 3:1 where no text sits, in the ${theme} theme`, () => {
      const get = (n: string) => token(block, n, token(dark, n, "#000000"));
      const bg = rgb(get("bg"));
      for (const colour of ["muted", "accent"]) {
        const open = mix(rgb(get(colour)), bg, GRAPH_OPEN_ALPHA);
        expect(contrast(open, bg), `${colour} at the open alpha`).toBeGreaterThanOrEqual(3);
      }
    });
  }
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
      // The lit part and the labels come at their own alpha. Each is judged over the graph's
      // own coats and over each other; the labels are in the muted colour, which darkens least.
      const lit = (under: number[]) => mix(rgb(get("accent")), under, GRAPH_STRONG_ALPHA);
      const label = (under: number[]) => mix(rgb(get("muted")), under, GRAPH_STRONG_ALPHA);
      Object.assign(pixels, {
        "lit part": lit(bg),
        "lit part over a node over an edge": lit(node(edge)),
        label: label(bg),
        "label over a node over an edge": label(node(edge)),
        "label over a lit part": label(lit(bg)),
      });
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

// A frame at the given page progress, fed straight to the graph, for tests that judge one draw.
function drawAt(
  b: ReturnType<typeof fakeBrowser>,
  progress: number,
  {
    labels = LABELS,
    settle = 0,
    time = 5000,
    idle = 0,
    boxes,
  }: {
    labels?: readonly AreaLabel[];
    settle?: number;
    time?: number;
    idle?: number;
    boxes?: () => Box[];
  } = {},
) {
  const frames: ((frame: MotionFrame) => void)[] = [];
  const motion: Motion = {
    onFrame: (fn) => frames.push(fn),
    onVariant: (fn) => fn("full"),
    wake() {},
  };
  const graph = startGraph(b.canvas, motion, b.win, labels, boxes);
  const frame = (now: number, p = progress) =>
    frames.forEach((fn) => fn({ now, dt: 16, progress: p, idle, settle }));
  frame(time - 16);
  frame(time);
  return { graph, frame };
}

describe("labels for the practice areas", () => {
  it("draws no label on the loose graph and all of them once it is ordered", () => {
    const top = fakeBrowser();
    drawAt(top, 0);
    expect(top.calls.labels).toEqual([]);
    const end = fakeBrowser();
    drawAt(end, 1);
    expect(end.calls.labels).toEqual(LABELS.map((l) => l.label));
  });

  it("shows them on the reduced graph, which is drawn complete", () => {
    const b = fakeBrowser({ reduced: true });
    start(b);
    expect(b.calls.labels).toEqual(LABELS.map((l) => l.label));
  });

  it("draws them no stronger than the strong alpha, so text over them keeps its contrast", () => {
    const b = fakeBrowser();
    let alpha = 0;
    const fillText = b.ctx.fillText;
    b.ctx.fillText = (text: string) => {
      alpha = b.ctx.globalAlpha;
      fillText(text);
    };
    drawAt(b, 1);
    expect(alpha).toBeGreaterThan(0);
    expect(alpha).toBeLessThanOrEqual(GRAPH_STRONG_ALPHA);
  });
});

describe("access paths lighting up", () => {
  it("draws a path in the making in ink and a granted one in the accent colour", () => {
    const b = fakeBrowser();
    drawAt(b, 0.55);
    expect(new Set(b.calls.strokeColours)).toEqual(
      new Set([baseTokens("--text"), baseTokens("--accent")]),
    );
  });

  it("lights every path once all are granted", () => {
    const b = fakeBrowser();
    drawAt(b, 1);
    expect(b.calls.strokeColours).toEqual([baseTokens("--accent")]);
  });

  it("goes back as the scroll does: the same position draws the same graph", () => {
    const b = fakeBrowser();
    const { frame } = drawAt(b, 0.55, { idle: 99_999 });
    const down = [...b.calls.segments];
    frame(5100, 1);
    frame(5200, 0);
    frame(5300, 0.55);
    // Follow time is 220 ms: a few frames after, the path is where it was.
    for (let t = 5316; t < 7000; t += 16) frame(t, 0.55);
    expect(b.calls.segments).toHaveLength(down.length);
    b.calls.segments.forEach((segment, i) => {
      expect(segment.to[0]).toBeCloseTo(down[i].to[0], 1);
      expect(segment.to[1]).toBeCloseTo(down[i].to[1], 1);
    });
  });
});

describe("lighting a part of the graph", () => {
  it("lights the area's nodes and the paths between them, and puts them out again", () => {
    const b = fakeBrowser({ reduced: true });
    const graph = start(b);
    const plain = b.calls.arcs.length;
    const strokes = b.calls.strokes;
    graph.highlight("governance");
    expect(b.calls.arcs.length).toBe(plain + AREAS.governance.nodes.length);
    expect(b.calls.strokes).toBe(strokes + 1);
    graph.highlight(null);
    expect(b.calls.arcs.length).toBe(plain);
    expect(b.calls.strokes).toBe(strokes);
  });

  it("lights the same part whatever raised it: the light is the graph's, not the pointer's", () => {
    const hovered = fakeBrowser({ reduced: true });
    start(hovered).highlight("streaming");
    const focused = fakeBrowser({ reduced: true });
    start(focused).highlight("streaming");
    expect(hovered.calls.arcs).toEqual(focused.calls.arcs);
    expect(hovered.calls.segments).toEqual(focused.calls.segments);
  });

  it("comes on over the follow time in the full variant and wakes the loop", () => {
    const b = fakeBrowser({ scroll: 2000 });
    const graph = start(b);
    runToRest(b);
    const plain = b.calls.arcs.length;
    graph.highlight("iac");
    expect(b.pending()).toBe(true);
    runToRest(b, 5000);
    expect(b.calls.arcs.length).toBe(plain + AREAS.iac.nodes.length);
  });

  it("is drawn no stronger than the strong alpha", () => {
    const b = fakeBrowser({ reduced: true });
    start(b).highlight("iac");
    expect(Math.max(...b.calls.strokeAlphas)).toBeLessThanOrEqual(GRAPH_STRONG_ALPHA);
  });
});

describe("where no text sits", () => {
  const onScreen: Box = { left: 100, top: 200, width: 300, height: 40 };
  const offScreen: Box = { left: 5000, top: 0, width: 10, height: 10 };
  // The area lit and its light fully on, at the end of the page where every label has arrived.
  const litAt = (progress: number, boxes?: () => Box[]) => {
    const b = fakeBrowser();
    const { graph, frame } = drawAt(b, progress, { boxes });
    graph.highlight("iac");
    for (let t = 5016; t < 8000; t += 16) frame(t);
    return b;
  };

  it("draws the lit part and the labels strong, then clears every text box on screen", () => {
    const b = litAt(1, () => [onScreen, offScreen]);
    const marks = b.calls.marks;
    const first = marks.findIndex((m) => m.mark === "rect");
    const last = marks.findLastIndex((m) => m.mark === "rect");
    const open = marks.slice(0, first);
    expect(new Set(open.map((m) => m.mark))).toEqual(new Set(["stroke", "fill", "text"]));
    expect(Math.min(...open.map((m) => m.alpha))).toBeGreaterThan(GRAPH_STRONG_ALPHA);
    expect(Math.max(...open.map((m) => m.alpha))).toBeCloseTo(GRAPH_OPEN_ALPHA, 2);
    // The clearing removes the open pass outright, with a margin, and only where text is on screen.
    expect(marks.slice(first, last + 1)).toEqual([
      { mark: "rect", alpha: 1, composite: "destination-out" },
    ]);
    expect(b.calls.erased).toEqual([[98, 198, 304, 44]]);
    // Everything after it is the faint graph, which is all that ever sits under text.
    const faint = marks.slice(last + 1);
    expect(faint.length).toBeGreaterThan(0);
    for (const m of faint) {
      expect(m.composite).toBe("source-over");
      expect(m.alpha).toBeLessThanOrEqual(GRAPH_STRONG_ALPHA);
    }
    expect(b.calls.labels).toEqual([...LABELS, ...LABELS].map((l) => l.label));
  });

  it("draws nothing above the strong alpha when it cannot tell where the text is", () => {
    const b = litAt(1);
    expect(b.calls.erased).toEqual([]);
    expect(Math.max(...b.calls.marks.map((m) => m.alpha))).toBeLessThanOrEqual(GRAPH_STRONG_ALPHA);
  });

  it("draws no open pass while nothing is lit and no label has arrived", () => {
    const b = fakeBrowser();
    let asked = 0;
    drawAt(b, 0, {
      boxes: () => {
        asked++;
        return [onScreen];
      },
    });
    expect(asked).toBe(0);
    expect(Math.max(...b.calls.marks.map((m) => m.alpha))).toBeLessThanOrEqual(GRAPH_MAX_ALPHA);
  });

  it("draws the still graph again on scroll, so the clearing follows the text", () => {
    const b = fakeBrowser({ reduced: true });
    const box = { ...onScreen };
    startGraph(b.canvas, startEngine(b.engineWin), b.win, LABELS, () => [box]);
    expect(b.calls.erased).toEqual([[98, 198, 304, 44]]);
    box.top = 600;
    b.fire("scroll");
    expect(b.calls.erased).toEqual([[98, 598, 304, 44]]);
  });
});

describe("settling at the contact section", () => {
  // The graph at the top of the page wanders over time; settled, it holds still.
  const wander = (settle: number) => {
    const b = fakeBrowser();
    const { frame } = drawAt(b, 0, { settle, time: 1000 });
    const first = [...b.calls.arcs];
    frame(9000);
    return { first, later: [...b.calls.arcs] };
  };

  it("wanders while the section is out of view", () => {
    const { first, later } = wander(0);
    expect(later).not.toEqual(first);
  });

  it("slows as the section comes into view and stops once all of it is", () => {
    const moved = (settle: number) => {
      const { first, later } = wander(settle);
      return first.reduce(
        (sum, [x, y], i) => sum + Math.hypot(later[i][0] - x, later[i][1] - y),
        0,
      );
    };
    expect(moved(0.5)).toBeLessThan(moved(0));
    expect(moved(0.5)).toBeGreaterThan(0);
    expect(moved(1)).toBe(0);
  });

  it("marks the page settled once the whole section is in view, and not before", () => {
    const b = fakeBrowser({ closing: { top: 950, height: 100 } });
    start(b);
    expect(b.root.dataset.settled).toBeUndefined();
    b.closingRect.top = 900;
    b.fire("scroll");
    expect(b.root.dataset.settled).toBe("true");
    b.closingRect.top = 950;
    b.fire("scroll");
    expect(b.root.dataset.settled).toBeUndefined();
  });

  it("opens settled when loaded at the section's hash", () => {
    const b = fakeBrowser({ closing: { top: 5000, height: 100 }, hash: "#contact" });
    start(b);
    expect(b.root.dataset.settled).toBe("true");
  });
});
