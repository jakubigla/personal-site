import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EDGES, LAYERS, NODES } from "./data";
import { orderedPosition, buildScene } from "./scene";

describe("the data set", () => {
  it("names every node and layer once, and every edge joins two named nodes", () => {
    const ids = NODES.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const layer of LAYERS) expect(NODES.some((n) => n.layer === layer)).toBe(true);
    for (const e of EDGES) {
      expect(ids).toContain(e.from);
      expect(ids).toContain(e.to);
    }
  });

  it("uses no name that the page content already holds, and none that reads as a real one", () => {
    const content = readFileSync(new URL("../../content/en.yaml", import.meta.url), "utf8");
    const names = [...NODES.map((n) => n.id), ...LAYERS];
    for (const name of names) {
      expect(content.toLowerCase()).not.toContain(name.toLowerCase());
      expect(name).toMatch(/^[A-Z][a-z]+( [A-Z][a-z]+)?$/);
    }
  });
});

describe("buildScene", () => {
  it("is loose at progress 0: nobody sits on a layer row and no path is drawn", () => {
    const scene = buildScene(0, 0, 1);
    const onRow = scene.nodes.filter((n) =>
      NODES.some((d) => d.id === n.id && Math.abs(orderedPosition(d).y - n.y) < 0.04),
    );
    expect(onRow.length).toBeLessThan(NODES.length / 2);
    expect(scene.edges.every((e) => e.drawn === 0)).toBe(true);
  });

  it("is ordered at progress 1: each node on its layer row, every path fully drawn", () => {
    const scene = buildScene(1, 12345, 0);
    for (const n of scene.nodes) {
      const def = NODES.find((d) => d.id === n.id)!;
      expect(n.x).toBeCloseTo(orderedPosition(def).x, 6);
      expect(n.y).toBeCloseTo(orderedPosition(def).y, 6);
    }
    expect(scene.edges.every((e) => e.drawn === 1)).toBe(true);
  });

  it("draws the paths one after another as progress rises", () => {
    const drawn = (p: number) => buildScene(p, 0, 0).edges.map((e) => e.drawn);
    const mid = drawn(0.7);
    expect(mid.some((d) => d === 1)).toBe(true);
    expect(mid.some((d) => d === 0)).toBe(true);
    for (let i = 1; i < mid.length; i++) expect(mid[i]).toBeLessThanOrEqual(mid[i - 1]);
  });

  it("holds still when drift is zero, whatever the time", () => {
    expect(buildScene(0.3, 1000, 0)).toEqual(buildScene(0.3, 99999, 0));
    expect(buildScene(0.3, 1000, 1)).not.toEqual(buildScene(0.3, 99999, 1));
  });
});
