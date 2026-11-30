import { AREA_IDS, type AreaId } from "./data";
import type { Graph } from "./graph";

// What the binder needs of a page: events bubbling up from the cards, and nothing else.
export interface CardHost {
  addEventListener(type: string, listener: (event: Event) => void): void;
}

interface CardEvent {
  target: { closest(selector: string): { dataset: Record<string, string | undefined> } | null };
  pointerType?: string;
}

const isArea = (value: string | undefined): value is AreaId => AREA_IDS.some((id) => id === value);

// A card names the part of the graph it relates to in data-graph-area. Hovering a card with a
// mouse or pen and focusing it with the keyboard light the same part; leaving or blurring puts
// it out. Delegated, so the cards need no script of their own and the engine owns every frame.
export function bindCards(host: CardHost, graph: Graph) {
  const listen = (type: string, fn: (event: CardEvent) => void) =>
    host.addEventListener(type, (event) => fn(event as unknown as CardEvent));
  const areaOf = (event: CardEvent) => {
    const value = event.target.closest?.("[data-graph-area]")?.dataset.graphArea;
    return isArea(value) ? value : null;
  };
  // A touch has no hover: its pointer events would light the graph for a tap and leave it lit.
  const hovering = (event: CardEvent) =>
    event.pointerType === "mouse" || event.pointerType === "pen";

  listen("pointerover", (event) => {
    if (hovering(event)) graph.highlight(areaOf(event));
  });
  listen("pointerout", (event) => {
    if (hovering(event) && areaOf(event)) graph.highlight(null);
  });
  listen("focusin", (event) => graph.highlight(areaOf(event)));
  listen("focusout", (event) => {
    if (areaOf(event)) graph.highlight(null);
  });
}
