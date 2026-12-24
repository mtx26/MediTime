type MediaType = "image/jpeg" | "application/pdf";
/**
 * `sent` is what the API reads. `safe` is the same content to show on the page: never the
 * chosen file itself, which could be a drawing or a page with a script, run as this site.
 */
export type Document = { sent: { mediaType: MediaType; data: string }; safe: Blob };
export class DocumentError extends Error { constructor(public reason: "unreadable" | "too_large") { super(reason); } }

export const documentTypes = "image/jpeg,image/png,image/webp,image/gif,application/pdf";
/** Enough to read small print; larger images only take longer to send. */
const longestSide = 2400;
const largestPdf = 5_000_000;

const base64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve((reader.result as string).split(",")[1]);
  reader.onerror = () => reject(new DocumentError("unreadable"));
  reader.readAsDataURL(blob);
});

/** Draws an image again, smaller: it also drops what a phone writes in it, such as the place. */
export async function shrink(file: Blob, side: number, crop = false): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => { throw new DocumentError("unreadable"); });
  const edge = Math.min(image.width, image.height);
  const [width, height] = crop ? [edge, edge] : [image.width, image.height];
  const scale = Math.min(1, side / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d")!;
  // A transparent image would come out black.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, (image.width - width) / 2, (image.height - height) / 2, width, height, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new DocumentError("unreadable"))), "image/jpeg", 0.85));
}

const prepare = async (mediaType: MediaType, safe: Blob): Promise<Document> => ({ sent: { mediaType, data: await base64(safe) }, safe });

export async function readDocument(file: File): Promise<Document> {
  if (file.type === "application/pdf") {
    if (file.size > largestPdf) throw new DocumentError("too_large");
    return prepare("application/pdf", new Blob([await file.arrayBuffer()], { type: "application/pdf" }));
  }
  return prepare("image/jpeg", await shrink(file, longestSide));
}
