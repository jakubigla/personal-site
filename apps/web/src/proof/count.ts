// A figure's numbers are found in its own text, so the content file keeps one plain string per value.
const NUMBER = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;

export const COUNT_MS = 1200;

export const hasNumber = (text: string) => text.search(NUMBER) !== -1;

const easeOut = (t: number) => 1 - (1 - t) ** 3;

// The text with every number scaled toward its final value: progress 0 shows zeros, 1 shows the text itself.
export function countText(final: string, progress: number): string {
  if (progress >= 1) return final;
  const eased = easeOut(Math.max(0, progress));
  return final.replace(NUMBER, (match) => {
    const grouped = match.includes(",");
    const decimals = match.split(".")[1]?.length ?? 0;
    const shown = Number(match.replaceAll(",", "")) * eased;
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
