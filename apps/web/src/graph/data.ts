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
