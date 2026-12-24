import { productCode } from "@meditime/client";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import wasm from "zxing-wasm/reader/zxing_reader.wasm?url";

// Served with the site: by default the library fetches it from a public CDN.
prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? wasm : prefix + path) } });

/** Product code printed on a medicine box, as the small square DataMatrix. */
export async function readBoxCode(image: ImageData | Blob): Promise<string | null> {
  const [found] = await readBarcodes(image, { formats: ["DataMatrix"], tryHarder: true, maxNumberOfSymbols: 1 });
  return found ? productCode(found.text) : null;
}
