import { describe, expect, it } from "vitest";
import { bindCards } from "./cards";
import type { AreaId } from "./data";
import type { Graph } from "./graph";

// A page that bubbles events from a card, or from something outside every card.
function page() {
  const handlers = new Map<string, (event: Event) => void>();
  const lit: (AreaId | null)[] = [];
  const graph: Graph = { highlight: (area) => lit.push(area) };
  bindCards({ addEventListener: (type, fn) => handlers.set(type, fn) }, graph);
  const card = (area?: string) => ({
    closest: () => (area ? { dataset: { graphArea: area } } : null),
  });
  const fire = (type: string, target: ReturnType<typeof card>, pointerType?: string) =>
    handlers.get(type)?.({ target, pointerType } as unknown as Event);
  return { lit, card, fire };
}

describe("cards lighting the graph", () => {
  it("lights the card's area on hover with a mouse and puts it out on leaving", () => {
    const { lit, card, fire } = page();
    fire("pointerover", card("governance"), "mouse");
    fire("pointerout", card("governance"), "mouse");
    expect(lit).toEqual(["governance", null]);
  });

  it("lights the same area on keyboard focus as on hover, and puts it out on blur", () => {
    const hovered = page();
    fire("pointerover", hovered.card("iac"), "mouse");
    const focused = page();
    fire("focusin", focused.card("iac"));
    fire("focusout", focused.card("iac"));
    expect(focused.lit).toEqual([...hovered.lit, null]);

    function fire(type: string, target: ReturnType<typeof hovered.card>, pointerType?: string) {
      (type === "focusin" || type === "focusout" ? focused : hovered).fire(
        type,
        target,
        pointerType,
      );
    }
  });

  it("lights nothing for a touch, which has no hover", () => {
    const { lit, card, fire } = page();
    fire("pointerover", card("iac"), "touch");
    fire("pointerout", card("iac"), "touch");
    expect(lit).toEqual([]);
  });

  it("ignores what is not a card, and a card naming an area the graph does not have", () => {
    const { lit, card, fire } = page();
    fire("pointerover", card(), "mouse");
    fire("focusout", card());
    fire("focusin", card("no-such-area"));
    expect(lit.every((area) => area === null)).toBe(true);
  });

  it("moves the light from one card straight to the next", () => {
    const { lit, card, fire } = page();
    fire("pointerover", card("streaming"), "mouse");
    fire("pointerover", card("iac"), "mouse");
    expect(lit).toEqual(["streaming", "iac"]);
  });
});
