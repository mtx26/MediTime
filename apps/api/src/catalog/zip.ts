import { createInflateRaw } from "node:zlib";

/**
 * The files of a zip archive held in memory, each one inflated as it is read: the archive is
 * small, what it holds is not. Only what such an archive needs is read: the directory at its
 * end, files stored or deflated, no encryption and no archive over 4 GB.
 */
export function unzip(archive: Buffer): Map<string, () => AsyncIterable<Uint8Array>> {
  // The directory is found from the record that ends the archive, which a comment may follow.
  const end = archive.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) throw new Error("not a zip archive");
  const files = new Map<string, () => AsyncIterable<Uint8Array>>();
  let at = archive.readUInt32LE(end + 16);
  for (let left = archive.readUInt16LE(end + 10); left > 0; left--) {
    if (archive.readUInt32LE(at) !== 0x02014b50) throw new Error("the zip directory is damaged");
    const method = archive.readUInt16LE(at + 10), size = archive.readUInt32LE(at + 20), nameLength = archive.readUInt16LE(at + 28);
    const header = archive.readUInt32LE(at + 42), name = archive.toString("utf8", at + 46, at + 46 + nameLength);
    // The name and the extra field are repeated before the data, not always with the same length.
    const start = header + 30 + archive.readUInt16LE(header + 26) + archive.readUInt16LE(header + 28);
    const data = archive.subarray(start, start + size);
    files.set(name, async function* () {
      if (method !== 0 && method !== 8) throw new Error(`${name} is compressed in a way this does not read`);
      if (method === 0) { yield data; return; }
      const inflate = createInflateRaw();
      inflate.end(data);
      yield* inflate as AsyncIterable<Uint8Array>;
    });
    at += 46 + nameLength + archive.readUInt16LE(at + 30) + archive.readUInt16LE(at + 32);
  }
  return files;
}
