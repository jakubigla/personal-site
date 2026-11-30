import { describe, expect, it } from "vitest";
import {
  FRAME_BUDGET_MS,
  FRAME_WINDOW_MS,
  LOW_CORES,
  LOW_MEMORY_GB,
  actProgress,
  chooseVariant,
  createFrameMonitor,
  pageProgress,
  settleProgress,
  slideVector,
} from "./policy";

const capable = { reducedMotion: false, cores: 8, memoryGb: 8 };

describe("chooseVariant", () => {
  it("keeps full motion on a capable device", () => {
    expect(chooseVariant(capable)).toBe("full");
  });

  it("drops to reduced when the user prefers reduced motion", () => {
    expect(chooseVariant({ ...capable, reducedMotion: true })).toBe("reduced");
  });

  it("drops to reduced at the core threshold and keeps full just above it", () => {
    expect(chooseVariant({ ...capable, cores: LOW_CORES })).toBe("reduced");
    expect(chooseVariant({ ...capable, cores: LOW_CORES + 1 })).toBe("full");
  });

  it("drops to reduced at the memory threshold and keeps full just above it", () => {
    expect(chooseVariant({ ...capable, memoryGb: LOW_MEMORY_GB })).toBe("reduced");
    expect(chooseVariant({ ...capable, memoryGb: LOW_MEMORY_GB + 0.5 })).toBe("full");
  });

  it("judges on what is reported when the browser hides memory or cores", () => {
    expect(chooseVariant({ reducedMotion: false })).toBe("full");
    expect(chooseVariant({ reducedMotion: false, memoryGb: 1 })).toBe("reduced");
    expect(chooseVariant({ reducedMotion: false, cores: 2 })).toBe("reduced");
  });
});

// Feeds a monitor frames of a fixed length, returning the time at which it first reported slow.
function feed(frameMs: number, seconds: number) {
  const monitor = createFrameMonitor();
  let t = 0;
  monitor.frame(t);
  while (t < seconds * 1000) {
    t += frameMs;
    if (monitor.frame(t)) return t;
  }
  return null;
}

describe("createFrameMonitor", () => {
  it("reports slow once the median frame has stayed over budget for the window", () => {
    const at = feed(FRAME_BUDGET_MS + 10, 3);
    expect(at).not.toBeNull();
    expect(at).toBeGreaterThanOrEqual(FRAME_WINDOW_MS);
    expect(at).toBeLessThan(FRAME_WINDOW_MS + 100);
  });

  it("never reports slow at a steady 60 fps", () => {
    expect(feed(16.7, 5)).toBeNull();
  });

  it("is not fooled by a few long frames among fast ones", () => {
    const monitor = createFrameMonitor();
    let t = 0;
    monitor.frame(t);
    let slow = false;
    for (let i = 0; i < 300; i++) {
      t += i % 10 === 0 ? 120 : 16;
      slow ||= monitor.frame(t);
    }
    expect(slow).toBe(false);
  });

  it("does not count the resting gap after reset() as a slow frame", () => {
    const monitor = createFrameMonitor();
    monitor.frame(0);
    monitor.frame(16);
    monitor.reset();
    // Without the reset this 5 s gap would be the median of the window and trip the monitor.
    expect(monitor.frame(5016)).toBe(false);
  });

  it("treats a frame exactly at the budget as on budget", () => {
    expect(feed(FRAME_BUDGET_MS, 3)).toBeNull();
  });

  it("ignores the gap across a pause and starts a fresh window", () => {
    const monitor = createFrameMonitor();
    let t = 0;
    monitor.frame(t);
    for (let i = 0; i < 20; i++) monitor.frame((t += 16));
    monitor.reset();
    t += 60_000;
    expect(monitor.frame(t)).toBe(false);
    for (let i = 0; i < 100; i++) expect(monitor.frame((t += 16))).toBe(false);
  });
});

describe("actProgress", () => {
  const vh = 1000;
  it("is 0 while the act is below the viewport", () => {
    expect(actProgress({ top: 1000, height: 400 }, vh)).toBe(0);
    expect(actProgress({ top: 1500, height: 400 }, vh)).toBe(0);
  });
  it("is 1 once the act has entered far enough", () => {
    expect(actProgress({ top: 100, height: 400 }, vh)).toBe(1);
    expect(actProgress({ top: -2000, height: 400 }, vh)).toBe(1);
  });
  it("rises monotonically while the act enters", () => {
    const a = actProgress({ top: 800, height: 400 }, vh);
    const b = actProgress({ top: 600, height: 400 }, vh);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(b).toBeLessThanOrEqual(1);
  });
});

describe("pageProgress", () => {
  it("runs from 0 at the top to 1 at the bottom and stays inside that range", () => {
    expect(pageProgress(0, 3000, 1000)).toBe(0);
    expect(pageProgress(1000, 3000, 1000)).toBe(0.5);
    expect(pageProgress(2000, 3000, 1000)).toBe(1);
    expect(pageProgress(2500, 3000, 1000)).toBe(1);
    expect(pageProgress(-50, 3000, 1000)).toBe(0);
  });

  it("stays at 0 on a page that does not scroll", () => {
    expect(pageProgress(0, 800, 1000)).toBe(0);
  });
});

describe("settleProgress", () => {
  it("is 0 below the viewport, rises as the element comes in, and is 1 once all of it is in view", () => {
    expect(settleProgress({ top: 1200, height: 100 }, 1000)).toBe(0);
    expect(settleProgress({ top: 950, height: 100 }, 1000)).toBeCloseTo(0.5, 6);
    expect(settleProgress({ top: 900, height: 100 }, 1000)).toBe(1);
    expect(settleProgress({ top: 100, height: 100 }, 1000)).toBe(1);
  });

  it("is 0 for an element with no height", () => {
    expect(settleProgress({ top: 0, height: 0 }, 1000)).toBe(0);
  });
});

describe("slideVector", () => {
  it("reads an act's slide direction from its data attributes", () => {
    expect(slideVector({ actDx: "-0.196", actDy: "-0.981" })).toEqual({
      dx: "-0.196",
      dy: "-0.981",
    });
  });

  it("leaves out a missing or non-numeric value, so the stylesheet's default applies", () => {
    expect(slideVector({})).toEqual({ dx: undefined, dy: undefined });
    expect(slideVector({ actDx: "", actDy: "1; color: red" })).toEqual({
      dx: undefined,
      dy: undefined,
    });
    expect(slideVector({ actDx: "Infinity", actDy: "0.5" })).toEqual({ dx: undefined, dy: "0.5" });
  });
});
