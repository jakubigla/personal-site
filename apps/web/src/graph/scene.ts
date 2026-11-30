import { AREAS, EDGES, LAYERS, NODES, type AreaId, type GraphNode } from "./data";

export interface Point {
  x: number;
  y: number;
}

export interface SceneNode extends Point {
  id: string;
  layer: number;
}

export interface Scene {
  // Normalised to the unit square; the renderer scales them to the canvas.
  nodes: SceneNode[];
  // Share of each access path drawn, 0 to 1, in EDGES order.
  edges: { index: number; a: SceneNode; b: SceneNode; drawn: number }[];
  // How visible the loose web of thin edges is, 1 at the hero fading to 0 as the access paths
  // start to draw (the edges join the same nodes, so the web becomes the paths).
  loose: number;
}

// How far a drifting node wanders, as a share of the canvas.
export const DRIFT_AMPLITUDE = 0.035;
// Edges are drawn one after another between these two progress values.
const EDGES_FROM = 0.4;
const EDGES_SPAN = 0.1;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

// A stable pseudo-random value per node and salt, so the loose layout is the same on every visit.
function seeded(id: string, salt: number) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10_000) / 10_000;
}

export function loosePosition(node: GraphNode): Point {
  return { x: 0.05 + seeded(node.id, 1) * 0.9, y: 0.05 + seeded(node.id, 2) * 0.9 };
}

export function orderedPosition(node: GraphNode): Point {
  const layer = LAYERS.indexOf(node.layer);
  const peers = NODES.filter((n) => n.layer === node.layer);
  const slot = peers.indexOf(node);
  return {
    x: (slot + 0.5) / peers.length,
    y: (layer + 0.5) / LAYERS.length,
  };
}

// progress 0 is the loose, drifting state; 1 is the ordered, layered state with every path drawn.
// drift (0 to 1) scales the wandering, so a graph at rest holds still.
// ease shapes the loose-to-ordered move; the renderer passes the curve from the easing tokens.
export function buildScene(
  progress: number,
  time: number,
  drift: number,
  ease: (t: number) => number = (t) => t,
): Scene {
  const p = clamp01(progress);
  const t = ease(p);
  const wander = DRIFT_AMPLITUDE * drift * (1 - t);
  const placed = new Map<string, SceneNode>();
  const nodes = NODES.map((node) => {
    const from = loosePosition(node);
    const to = orderedPosition(node);
    const phase = seeded(node.id, 3) * Math.PI * 2;
    const speed = 0.0004 + seeded(node.id, 4) * 0.0004;
    const point = {
      x: from.x + (to.x - from.x) * t + Math.sin(time * speed + phase) * wander,
      y: from.y + (to.y - from.y) * t + Math.cos(time * speed * 1.3 + phase) * wander,
    };
    const placedNode = { id: node.id, layer: LAYERS.indexOf(node.layer), ...point };
    placed.set(node.id, placedNode);
    return placedNode;
  });
  const edges = EDGES.map((edge, i) => ({
    index: i,
    a: placed.get(edge.from) as SceneNode,
    b: placed.get(edge.to) as SceneNode,
    drawn: clamp01((p - (EDGES_FROM + (0.5 * i) / EDGES.length)) / EDGES_SPAN),
  }));
  return { nodes, edges, loose: 1 - clamp01(p / EDGES_FROM) };
}

// The part of the graph an area stands for: its nodes, and the access paths between two of them.
export function areaPart(area: AreaId) {
  const nodes = new Set(AREAS[area].nodes);
  const edges = new Set(
    EDGES.flatMap((edge, i) => (nodes.has(edge.from) && nodes.has(edge.to) ? [i] : [])),
  );
  return { nodes, edges };
}

// A screen is wider than it is tall; the unit square of the layout is stretched to this ratio
// before a direction is read off it, so a card slides at the angle the edge has on a desktop.
const REFERENCE_ASPECT = 1.6;

// The unit direction an access path runs, from its identity end to its data end, in the ordered
// layout. A work card slides in along this line.
export function edgeDirection(edgeIndex: number): Point {
  const edge = EDGES[edgeIndex];
  const find = (id: string) => orderedPosition(NODES.find((n) => n.id === id) as GraphNode);
  const from = find(edge.from);
  const to = find(edge.to);
  const dx = (to.x - from.x) * REFERENCE_ASPECT;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  return { x: dx / length, y: dy / length };
}
