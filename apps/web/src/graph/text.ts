import type { Box } from "./graph";

const TEXT_NODE = 3;

const holdsText = (el: Element) =>
  [...el.childNodes].some((node) => node.nodeType === TEXT_NODE && node.nodeValue?.trim());

// Where the page's text is, for the graph to keep its open pass clear of: every element that
// holds text of its own, measured each time it is asked, since scrolling and the acts move them.
// The elements found are kept between calls, and found again once one of them has left the page
// or no longer holds text of its own: a script that swaps an element's text for child elements
// (or back, as the proof strip's count does) would otherwise leave text in no box.
export function textBoxes(root: Pick<ParentNode, "querySelectorAll">): () => Box[] {
  let holders: Element[] | null = null;
  return () => {
    if (!holders || holders.some((el) => !el.isConnected || !holdsText(el))) {
      holders = [...root.querySelectorAll("*")].filter(holdsText);
    }
    return holders
      .map((el) => el.getBoundingClientRect())
      .filter((box) => box.width > 0 && box.height > 0);
  };
}
