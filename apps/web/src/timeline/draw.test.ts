import { describe, expect, it } from "vitest";
import { DRAW_REACH, drawProgress, litNodes, nodePositions } from "./draw";

const VIEW = 1000;
const LIST = { top: 0, height: 2000 };

describe("drawProgress", () => {
  it("is 0 while the list is below the reach line", () => {
    expect(drawProgress({ ...LIST, top: VIEW * DRAW_REACH + 50 }, VIEW)).toBe(0);
  });

  it("grows as the list scrolls up through the reach line", () => {
    const early = drawProgress({ ...LIST, top: 300 }, VIEW);
    const later = drawProgress({ ...LIST, top: -300 }, VIEW);
    expect(early).toBeGreaterThan(0);
    expect(later).toBeGreaterThan(early);
  });

  it("goes back down when the visitor scrolls back up", () => {
    const down = drawProgress({ ...LIST, top: -400 }, VIEW);
    const up = drawProgress({ ...LIST, top: 100 }, VIEW);
    expect(up).toBeLessThan(down);
  });

  it("is 1 once the reach line is past the end of the list", () => {
    expect(drawProgress({ ...LIST, top: -LIST.height }, VIEW)).toBe(1);
  });

  it("is 0 for a list with no height", () => {
    expect(drawProgress({ top: 0, height: 0 }, VIEW)).toBe(0);
  });
});

describe("nodePositions", () => {
  it("gives each node's centre as a share of the list's height", () => {
    expect(nodePositions({ top: 100, height: 400 }, [150, 300, 500])).toEqual([0.125, 0.5, 1]);
  });
});

describe("litNodes", () => {
  const positions = [0.1, 0.4, 0.8];

  it("lights none before the line reaches the first", () => {
    expect(litNodes(0.05, positions)).toEqual([false, false, false]);
  });

  it("lights each node once the line has reached it, and no later one", () => {
    expect(litNodes(0.4, positions)).toEqual([true, true, false]);
  });

  it("lights every node when the line is fully drawn", () => {
    expect(litNodes(1, positions)).toEqual([true, true, true]);
  });
});
