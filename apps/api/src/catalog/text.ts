const utf8 = new TextDecoder("utf-8", { fatal: true });
const latin = new TextDecoder("windows-1252");

/**
 * The lines of a download, read as it arrives: the Belgian list weighs 60 MB. Each line is
 * decoded on its own because the French files are not all in the same encoding, and the one
 * that is UTF-8 today was Latin-1 before.
 */
export async function* lines(body: AsyncIterable<Uint8Array>): AsyncGenerator<string> {
  const decode = (bytes: Buffer) => {
    const line = bytes.at(-1) === 0x0d ? bytes.subarray(0, -1) : bytes;
    try { return utf8.decode(line); } catch { return latin.decode(line); }
  };
  let rest: Buffer = Buffer.alloc(0), first = true;
  const out = (bytes: Buffer) => {
    const line = decode(bytes);
    if (!first) return line;
    first = false;
    return line.replace(/^\uFEFF/, "");
  };
  for await (const chunk of body) {
    // A line feed is the same byte in both encodings and never part of another character.
    let start = 0, end: number;
    const data = rest.length ? Buffer.concat([rest, chunk]) : Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
    while ((end = data.indexOf(0x0a, start)) !== -1) {
      yield out(data.subarray(start, end));
      start = end + 1;
    }
    // Copied: the chunk it points into is reused by the stream.
    rest = Buffer.from(data.subarray(start));
  }
  if (rest.length) yield out(rest);
}

/** CSV records: a quoted field may hold line feeds, so a record ends when its quotes are balanced. */
export async function* records(source: AsyncIterable<string>): AsyncGenerator<string> {
  let open = "";
  for await (const line of source) {
    const record = open ? `${open}\n${line}` : line;
    if ((record.split('"').length - 1) % 2) { open = record; continue; }
    open = "";
    if (record) yield record;
  }
  if (open) yield open;
}

/** The fields of one CSV record: quotes protect separators, and are doubled to stand for themselves. */
export function fields(record: string, separator: string): string[] {
  const found: string[] = [];
  let field = "", quoted = false;
  for (let i = 0; i < record.length; i++) {
    const ch = record[i];
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (record[i + 1] === '"') { field += '"'; i++; }
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === separator) { found.push(field); field = ""; }
    else field += ch;
  }
  found.push(field);
  return found;
}

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unescape = (text: string) => text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/giu, (whole, hex: string, decimal: string, name: string) =>
  hex ? String.fromCodePoint(parseInt(hex, 16)) : decimal ? String.fromCodePoint(Number(decimal)) : entities[name] ?? whole);

/**
 * The records of a flat XML export, `<tag><A>1</A><B/></tag>` repeated, as objects of their
 * fields. Read as the file arrives: one of them weighs 55 MB, written on a single line.
 */
export async function* elements(body: AsyncIterable<Uint8Array>, tag: string): AsyncGenerator<Record<string, string>> {
  const decoder = new TextDecoder("utf-8"), open = `<${tag}>`, close = `</${tag}>`;
  let rest = "";
  const read = function* () {
    let from = 0, end: number;
    while ((end = rest.indexOf(close, from)) !== -1) {
      const record = rest.slice(rest.indexOf(open, from) + open.length, end);
      yield Object.fromEntries([...record.matchAll(/<(\w+)>([^<]*)<\/\1>/gu)].map(([, field, value]) => [field, unescape(value).trim()]));
      from = end + close.length;
    }
    rest = rest.slice(from);
  };
  for await (const chunk of body) {
    rest += decoder.decode(chunk, { stream: true });
    yield* read();
  }
}
