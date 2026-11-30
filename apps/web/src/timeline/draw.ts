// Where on the screen the line "is": the point of the viewport the drawn end follows, as a share
// of its height. Below the middle, so a role lights up as its card is well into view.
export const DRAW_REACH = 0.6;

// 0 while the list's top is below the reach line, 1 once the reach line has passed its bottom.
export function drawProgress(rect: { top: number; height: number }, viewportHeight: number) {
  if (rect.height <= 0) return 0;
  return Math.min(1, Math.max(0, (viewportHeight * DRAW_REACH - rect.top) / rect.height));
}

// Each node's centre as a share of the list's height, measured top to bottom.
export function nodePositions(list: { top: number; height: number }, centres: readonly number[]) {
  return centres.map((y) => (y - list.top) / list.height);
}

// A node is lit once the drawn line has reached its centre.
export function litNodes(progress: number, positions: readonly number[]) {
  return positions.map((position) => progress >= position);
}
