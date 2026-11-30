import { describe, expect, it } from "vitest";
import { textBoxes } from "./text";

// An element with the given child nodes and box; a text node is { nodeType: 3, nodeValue }.
const element = (children: { nodeType: number; nodeValue: string | null }[], box: number[]) => ({
  childNodes: children,
  isConnected: true,
  getBoundingClientRect: () => ({ left: box[0], top: box[1], width: box[2], height: box[3] }),
});
const text = (value: string) => ({ nodeType: 3, nodeValue: value });
const tag = { nodeType: 1, nodeValue: null };

describe("where the page's text is", () => {
  it("is the box of every element that holds text of its own, and no other", () => {
    const heading = element([text("A heading")], [0, 0, 100, 40]);
    const wrapper = element([text("\n  "), tag, text(" ")], [0, 0, 500, 500]);
    const icon = element([], [10, 10, 16, 16]);
    const root = { querySelectorAll: () => [heading, wrapper, icon] };
    expect(textBoxes(root as unknown as ParentNode)()).toEqual([
      { left: 0, top: 0, width: 100, height: 40 },
    ]);
  });

  it("leaves out text that takes no room, as when it is hidden", () => {
    const hidden = element([text("Gone")], [0, 0, 0, 0]);
    const root = { querySelectorAll: () => [hidden] };
    expect(textBoxes(root as unknown as ParentNode)()).toEqual([]);
  });

  it("measures the boxes afresh each time, as scrolling moves them", () => {
    const box = [0, 0, 100, 20];
    const root = { querySelectorAll: () => [element([text("Moving")], box)] };
    const boxes = textBoxes(root as unknown as ParentNode);
    expect(boxes()[0].top).toBe(0);
    box[1] = 300;
    expect(boxes()[0].top).toBe(300);
  });

  it("finds the text again once a script moves it into new elements and back", () => {
    // A figure whose text is swapped for two spans while it counts, then set back when it lands.
    const figure = element([text("12")], [0, 0, 80, 30]);
    const kept = element([text("12")], [0, 0, 1, 1]);
    const counted = element([text("3")], [0, 0, 80, 30]);
    let page = [figure];
    const root = { querySelectorAll: () => page };
    const boxes = textBoxes(root as unknown as ParentNode);
    expect(boxes()).toEqual([{ left: 0, top: 0, width: 80, height: 30 }]);

    figure.childNodes = [tag, tag];
    page = [figure, kept, counted];
    expect(boxes()).toEqual([
      { left: 0, top: 0, width: 1, height: 1 },
      { left: 0, top: 0, width: 80, height: 30 },
    ]);

    figure.childNodes = [text("12")];
    kept.isConnected = false;
    counted.isConnected = false;
    page = [figure];
    expect(boxes()).toEqual([{ left: 0, top: 0, width: 80, height: 30 }]);
  });
});
