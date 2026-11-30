import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AREA_IDS, AREAS, EDGES, LAYERS, NODES } from "./data";
import { areaPart, buildScene, edgeDirection, orderedPosition } from "./scene";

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
  it("shows a loose web of edges at the hero that fades as the paths start to draw", () => {
    expect(buildScene(0, 0, 1).loose).toBe(1);
    expect(buildScene(0.2, 0, 1).loose).toBeCloseTo(0.5);
    expect(buildScene(0.4, 0, 1).loose).toBe(0);
    expect(buildScene(1, 0, 0).loose).toBe(0);
  });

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

describe("the areas of the graph", () => {
  it("ties each area to real nodes, a label anchor among them, and a path between two of them", () => {
    const ids = NODES.map((n) => n.id);
    for (const area of AREA_IDS) {
      const { anchor, nodes, edge } = AREAS[area];
      for (const id of nodes) expect(ids, `${area}: ${id}`).toContain(id);
      expect(nodes, `${area} anchor`).toContain(anchor);
      expect(nodes, `${area} edge from`).toContain(EDGES[edge].from);
      expect(nodes, `${area} edge to`).toContain(EDGES[edge].to);
    }
  });

  it("anchors each label on a node of its own, so no two labels pile up", () => {
    const anchors = AREA_IDS.map((area) => AREAS[area].anchor);
    expect(new Set(anchors).size).toBe(anchors.length);
  });

  it("names the paths between an area's nodes as the paths that light with it", () => {
    const { nodes, edges } = areaPart("governance");
    expect(nodes).toEqual(new Set(["Vega Circle", "Altair Guild", "Lyra", "Orion"]));
    const joined = [...edges].map((i) => `${EDGES[i].from}>${EDGES[i].to}`).sort();
    expect(joined).toEqual(["Altair Guild>Lyra", "Altair Guild>Orion", "Vega Circle>Lyra"]);
  });
});

describe("the direction a path runs", () => {
  it("is a unit vector that heads from the identity layer towards the data layers", () => {
    for (let i = 0; i < EDGES.length; i++) {
      const { x, y } = edgeDirection(i);
      expect(Math.hypot(x, y)).toBeCloseTo(1, 6);
      expect(y).toBeGreaterThan(0);
    }
  });

  it("follows its own edge: the paths that lean differently give different directions", () => {
    const first = edgeDirection(0);
    const slanted = edgeDirection(3);
    expect(Math.abs(first.x - slanted.x)).toBeGreaterThan(0.1);
  });
});
