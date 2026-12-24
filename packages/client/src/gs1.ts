/** Lengths of the fixed-size elements found on medicine boxes: expiry, production and best-before dates. */
const fixed: Record<string, number> = { 11: 6, 15: 6, 17: 6 };

/**
 * Product code of a medicine box, from the text of its DataMatrix (GS1): either written
 * with its identifiers, `(01)05400000000001(17)271231`, or raw, where elements of variable
 * length end with a separator.
 */
export function productCode(text: string): string | null {
  const written = /\(01\)\s*(\d{14})/.exec(text);
  if (written) return written[1];
  let rest = text.replace(/^\][a-zA-Z]\d/, "");
  while (rest) {
    if (rest[0] === "\x1d") { rest = rest.slice(1); continue; }
    const id = rest.slice(0, 2);
    if (id === "01") return /^01(\d{14})/.exec(rest)?.[1] ?? null;
    const end = fixed[id] ? 2 + fixed[id] : rest.indexOf("\x1d");
    if (end < 0) return null;
    rest = rest.slice(end);
  }
  return null;
}
