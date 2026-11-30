import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Motion, MotionFrame } from "../motion/engine";
import type { Variant } from "../motion/policy";
import { SEEN_KEY, SKIP_EVENTS, startOpening, type OpeningHost } from "./opening";
import { readTimings, totalMs } from "./timeline";
import { cssToken } from "../design/css-token";

const tokenCss = readFileSync(new URL("../design/tokens.css", import.meta.url), "utf8");
const token = (name: string) => cssToken(tokenCss, name);
const TOTAL = totalMs(readTimings(token));

const OLD = "JacOps - Cloud Native and Cyber Security";
const NEW = "Principal Data Platform Architect. Databricks Partner Champion.";

// A stand-in page: the overlay with its four parts, the root element, the engine's two feeds and
// the window's listeners. An event handler that touched preventDefault would throw here.
function page({ on = true, failsafeFired = false } = {}) {
  const el = (text = "") => ({ textContent: text, hidden: false, removed: false });
  const parts = { before: el(), selected: el(), caret: el(), after: el(OLD), headline: el(NEW) };
  const vars: Record<string, string> = {};
  const rootVars: Record<string, string> = {};
  const stageVars: Record<string, string> = {};
  const stage = {
    style: {
      setProperty: (k: string, v: string) => (stageVars[k] = v),
      removeProperty: (k: string) => delete stageVars[k],
    },
  };
  const opening = {
    style: { animation: "", setProperty: (k: string, v: string) => (vars[k] = v) },
    removed: false,
    remove() {
      this.removed = true;
    },
    querySelector: (selector: string) => parts[selector.slice(6, -1) as keyof typeof parts],
  };
  const root = {
    dataset: (on ? { act1: "on" } : {}) as Record<string, string>,
    style: {
      setProperty: (k: string, v: string) => (rootVars[k] = v),
      removeProperty: (k: string) => delete rootVars[k],
    },
  };
  const listeners = new Map<string, (event: object) => void>();
  const stored: Record<string, string> = {};
  const frames: ((frame: MotionFrame) => void)[] = [];
  const variants: ((variant: Variant) => void)[] = [];
  let wakes = 0;
  const motion: Motion = {
    onFrame: (fn) => frames.push(fn),
    onVariant: (fn) => variants.push(fn),
    wake: () => wakes++,
  };
  const win = {
    document: {
      documentElement: root,
      querySelector: (s: string) =>
        s === "[data-opening]" ? opening : s === "#hero .stage" ? stage : null,
    },
    getComputedStyle: (element: object) => ({
      getPropertyValue: (name: string) =>
        element === opening && name === "visibility"
          ? failsafeFired
            ? "hidden"
            : "visible"
          : token(name),
    }),
    sessionStorage: { setItem: (k: string, v: string) => (stored[k] = v) },
    addEventListener: (type: string, fn: (event: object) => void) => listeners.set(type, fn),
    removeEventListener: (type: string) => listeners.delete(type),
  } as unknown as OpeningHost;
  startOpening(motion, win);
  const frame = (now: number) =>
    frames.forEach((fn) => fn({ now, dt: 16, progress: 0, idle: 0, settle: 0 }));
  return {
    opening,
    parts,
    vars,
    stageVars,
    rootVars,
    root,
    stored,
    listeners,
    frame,
    variants,
    wakes: () => wakes,
  };
}

describe("a first visit", () => {
  it("starts from the old page: its title, no cursor, nothing tilted", () => {
    const p = page();
    p.frame(1000);
    expect(p.parts.after.textContent).toBe(OLD);
    expect(p.parts.caret.hidden).toBe(true);
    expect(p.vars["--tilt"]).toBe("0");
    expect(p.opening.removed).toBe(false);
  });

  it("selects, deletes and types the headline as the frames come", () => {
    const p = page();
    p.frame(0);
    p.frame(900);
    expect(p.parts.caret.hidden).toBe(false);
    expect(p.parts.selected.textContent?.length).toBeGreaterThan(0);
    p.frame(1050);
    expect([p.parts.selected.textContent, p.parts.after.textContent]).toEqual(["", ""]);
    p.frame(1600);
    expect(NEW.startsWith(p.parts.before.textContent ?? "x")).toBe(true);
    expect(p.parts.before.textContent?.length).toBeGreaterThan(0);
  });

  it("ends by itself after about 4 s: the overlay goes and the page is in its final state", () => {
    const p = page();
    p.frame(0);
    p.frame(TOTAL - 20);
    expect(p.opening.removed).toBe(false);
    p.frame(TOTAL + 20);
    expect(p.opening.removed).toBe(true);
    expect(p.root.dataset.act1).toBe("done");
    expect(p.stageVars).toEqual({});
  });

  it("sets its variables on the elements that use them, never on the root, which would restyle the page", () => {
    const p = page();
    p.frame(0);
    p.frame(TOTAL - 100);
    expect(Number(p.stageVars["--act1-assemble"])).toBeGreaterThan(0);
    expect(Number(p.stageVars["--act1-assemble"])).toBeLessThan(1);
    expect(p.rootVars).toEqual({});
  });

  it("plays once: the visit is recorded when it starts", () => {
    const p = page();
    expect(p.stored[SEEN_KEY]).toBeUndefined();
    p.frame(0);
    expect(p.stored[SEEN_KEY]).toBe("1");
  });

  it("keeps the engine's frame loop awake while it plays, since the loop would rest after 2 s", () => {
    const p = page();
    p.frame(0);
    p.frame(16);
    expect(p.wakes()).toBe(2);
  });
});

describe("skipping", () => {
  for (const event of SKIP_EVENTS) {
    it(`a ${event} during the sequence jumps straight to the final state`, () => {
      const p = page();
      p.frame(0);
      p.frame(800);
      p.listeners.get(event)?.({ type: event });
      expect(p.opening.removed).toBe(true);
      expect(p.root.dataset.act1).toBe("done");
      expect(p.listeners.size).toBe(0);
      // A late frame does nothing further.
      p.frame(900);
      expect(p.parts.before.textContent).not.toBe(NEW.slice(0, 3));
    });
  }

  it("covers a scroll, a key press and a tap", () => {
    expect(SKIP_EVENTS).toEqual(expect.arrayContaining(["scroll", "keydown", "touchstart"]));
  });

  it("ends when the engine switches to the reduced variant", () => {
    const p = page();
    p.frame(0);
    p.variants.forEach((fn) => fn("reduced"));
    expect(p.opening.removed).toBe(true);
    expect(p.root.dataset.act1).toBe("done");
  });
});

describe("the CSS failsafe", () => {
  it("is taken over by a script that runs, so a tab opened in the background still plays it", () => {
    const p = page();
    expect(p.opening.style.animation).toBe("none");
    p.frame(1000);
    expect(p.opening.removed).toBe(false);
    expect(p.stored[SEEN_KEY]).toBe("1");
  });

  it("already gave way: a late script plays nothing and leaves the visit unrecorded", () => {
    const p = page({ failsafeFired: true });
    expect(p.opening.removed).toBe(true);
    expect(p.root.dataset.act1).toBe("done");
    expect(p.listeners.size).toBe(0);
    p.frame(1000);
    expect(p.stored[SEEN_KEY]).toBeUndefined();
    expect(p.stageVars["--act1-assemble"]).toBeUndefined();
  });
});

describe("a repeat visit, reduced motion or a deep link", () => {
  it("does not play, removes the old page from the document and listens to nothing", () => {
    const p = page({ on: false });
    expect(p.opening.removed).toBe(true);
    expect(p.listeners.size).toBe(0);
    p.frame(0);
    expect(p.vars).toEqual({});
    expect(p.root.dataset.act1).toBeUndefined();
  });
});
