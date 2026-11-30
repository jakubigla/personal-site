// Reads one custom property's value from a stylesheet's text, for tests that check what ships.
// A plain text search, not a pattern built from the name: the first `<name>:` up to its `;`.
export function cssToken(css: string, name: string): string {
  const key = `${name}:`;
  const start = css.indexOf(key);
  if (start < 0) return "";
  const end = css.indexOf(";", start);
  if (end < 0) return "";
  return css.slice(start + key.length, end).trim();
}
