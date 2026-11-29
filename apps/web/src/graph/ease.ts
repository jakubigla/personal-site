// Reads the motion tokens (tokens.css) so the graph holds no duration or curve of its own.

// A CSS cubic-bezier(x1, y1, x2, y2) as a function of progress t in 0..1.
export function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const axis = (a: number, b: number, s: number) =>
    3 * a * (1 - s) ** 2 * s + 3 * b * (1 - s) * s ** 2 + s ** 3;
  return (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (axis(x1, x2, mid) < t) lo = mid;
      else hi = mid;
    }
    return axis(y1, y2, (lo + hi) / 2);
  };
}

export const identity = (t: number) => t;

// "cubic-bezier(0.2, 0.7, 0.2, 1)" -> its curve; anything else -> no easing.
export function parseCurve(value: string): (t: number) => number {
  const m = value.match(/^cubic-bezier\(\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*([^)]+)\)$/);
  if (!m) return identity;
  const n = m.slice(1, 5).map(Number);
  return n.some(Number.isNaN) ? identity : cubicBezier(n[0], n[1], n[2], n[3]);
}

// "220ms" or "0.22s" -> milliseconds; anything else -> 0 (follow the input at once).
export function parseDuration(value: string): number {
  const m = value.trim().match(/^([\d.]+)(ms|s)$/);
  if (!m) return 0;
  return Number(m[1]) * (m[2] === "s" ? 1000 : 1);
}
