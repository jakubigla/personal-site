import type { Box } from "./graph";

const TEXT_NODE = 3;

// Where the page's text is, for the graph to keep its open pass clear of: every element that
// holds text of its own, measured each time it is asked, since scrolling and the acts move them.
// The elements are found once; the page's text only changes inside elements that already held it.
export function textBoxes(root: Pick<ParentNode, "querySelectorAll">): () => Box[] {
  let holders: Element[] | null = null;
  return () => {
    holders ??= [...root.querySelectorAll("*")].filter((el) =>
      [...el.childNodes].some((node) => node.nodeType === TEXT_NODE && node.nodeValue?.trim()),
    );
    return holders
      .map((el) => el.getBoundingClientRect())
      .filter((box) => box.width > 0 && box.height > 0);
  };
}
