// The graph's whole data set. Every name is invented (stars and constellations), so none can
// collide with a real client, catalog, domain or team; the deny-list check in CI guards the rest.
export const LAYERS = ["Principals", "Catalogs", "Datasets"] as const;
export type Layer = (typeof LAYERS)[number];

export interface GraphNode {
  id: string;
  layer: Layer;
}

export interface GraphEdge {
  from: string;
  to: string;
}

export const NODES: readonly GraphNode[] = [
  { id: "Vega Circle", layer: "Principals" },
  { id: "Altair Guild", layer: "Principals" },
  { id: "Rigel Crew", layer: "Principals" },
  { id: "Deneb Troupe", layer: "Principals" },
  { id: "Lyra", layer: "Catalogs" },
  { id: "Orion", layer: "Catalogs" },
  { id: "Cygnus", layer: "Catalogs" },
  { id: "Draco", layer: "Datasets" },
  { id: "Pavo", layer: "Datasets" },
  { id: "Hydra", layer: "Datasets" },
  { id: "Aquila", layer: "Datasets" },
  { id: "Fornax", layer: "Datasets" },
];

// Access paths, drawn one by one in this order as the graph orders itself.
export const EDGES: readonly GraphEdge[] = [
  { from: "Vega Circle", to: "Lyra" },
  { from: "Altair Guild", to: "Lyra" },
  { from: "Altair Guild", to: "Orion" },
  { from: "Rigel Crew", to: "Orion" },
  { from: "Deneb Troupe", to: "Cygnus" },
  { from: "Lyra", to: "Draco" },
  { from: "Lyra", to: "Pavo" },
  { from: "Orion", to: "Hydra" },
  { from: "Orion", to: "Aquila" },
  { from: "Cygnus", to: "Fornax" },
  { from: "Cygnus", to: "Aquila" },
];

// The practice areas the page names. The wording lives in the content file; this list is the
// closed set of ids it may use, each tied to the part of the graph it stands for.
export const AREA_IDS = ["governance", "self-service", "iac", "streaming", "ai-delivery"] as const;
export type AreaId = (typeof AREA_IDS)[number];

export interface AreaGraph {
  // The node its label sits beside on the graph.
  anchor: string;
  // The part of the graph the area relates to: these nodes and the paths between them light up.
  nodes: readonly string[];
  // The access path (an index into EDGES) a work card on this area slides in along.
  edge: number;
}

export const AREAS: Record<AreaId, AreaGraph> = {
  governance: {
    anchor: "Lyra",
    nodes: ["Vega Circle", "Altair Guild", "Lyra", "Orion"],
    edge: 0,
  },
  "self-service": {
    anchor: "Altair Guild",
    nodes: ["Altair Guild", "Rigel Crew", "Orion", "Hydra", "Aquila"],
    edge: 3,
  },
  iac: {
    anchor: "Draco",
    nodes: ["Lyra", "Draco", "Pavo", "Orion", "Hydra"],
    edge: 5,
  },
  streaming: {
    anchor: "Cygnus",
    nodes: ["Deneb Troupe", "Cygnus", "Fornax", "Aquila"],
    edge: 4,
  },
  "ai-delivery": {
    anchor: "Hydra",
    nodes: ["Orion", "Hydra", "Aquila", "Cygnus"],
    edge: 8,
  },
};
