/** What the API reads: an image or a PDF, in base64. */
export type Document = { mediaType: "image/jpeg" | "application/pdf"; data: string };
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

export async function readDocument(file: File): Promise<Document> {
  if (file.type === "application/pdf") {
    if (file.size > largestPdf) throw new DocumentError("too_large");
    return { mediaType: "application/pdf", data: await base64(file) };
  }
  return { mediaType: "image/jpeg", data: await base64(await shrink(file, longestSide)) };
}
