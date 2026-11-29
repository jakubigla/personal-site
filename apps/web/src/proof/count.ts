// A figure's numbers are found in its own text, so the content file keeps one plain string per value.
const NUMBER = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;

export const hasNumber = (text: string) => text.search(NUMBER) !== -1;

// The text with every number scaled toward its final value: 0 shows zeros, 1 shows the text itself.
// `eased` is the count's progress after the caller's easing curve, so this holds no curve of its own.
export function countText(final: string, eased: number): string {
  if (eased >= 1) return final;
  const scale = Math.max(0, eased);
  return final.replace(NUMBER, (match) => {
    const grouped = match.includes(",");
    const decimals = match.split(".")[1]?.length ?? 0;
    const shown = Number(match.replaceAll(",", "")) * scale;
    // Rounded down so a count never shows more than its final value before it arrives.
    const factor = 10 ** decimals;
    const value = Math.floor(shown * factor) / factor;
    return value.toLocaleString("en-US", {
      useGrouping: grouped,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  });
}
