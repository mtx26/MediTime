import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import * as IntentLauncher from "expo-intent-launcher";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

/** `uri` is a private copy, to show on the page; `forget` it when done. */
export type Document = { sent: { mediaType: "image/jpeg" | "application/pdf"; data: string }; uri: string; name: string };
export class DocumentError extends Error { constructor(public reason: "unreadable" | "too_large" | "no_camera") { super(reason); } }

/** Enough to read small print; larger images only take longer to send. */
const longestSide = 2400;
const largestPdf = 5_000_000;

/** Deletes a copy made by the pickers: a prescription must not stay in the phone's temporary files. */
export function forget(uri: string) {
  if (Platform.OS === "web") return;
  try { new File(uri).delete(); } catch { /* Already gone. */ }
}

/** Draws an image again, smaller, as a JPEG: it also drops what a phone writes in it, such as the place. */
export async function shrink({ uri, width, height }: { uri: string; width: number; height: number }, side: number) {
  try {
    const context = ImageManipulator.manipulate(uri);
    if (Math.max(width, height) > side) context.resize(width > height ? { width: side } : { height: side });
    const result = await (await context.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
    if (!result.base64) throw new DocumentError("unreadable");
    return { uri: result.uri, data: result.base64 };
  } catch { throw new DocumentError("unreadable"); } finally { forget(uri); }
}

/** A photo taken now or chosen among those of the phone, `framed` in a square or whole. Null when the person gives up. */
export async function pickImage(from: "camera" | "library", framed = false): Promise<ImagePicker.ImagePickerAsset | null> {
  if (from === "camera" && Platform.OS !== "web" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new DocumentError("no_camera");
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1, ...(framed && { allowsEditing: true, aspect: [1, 1] }) };
  const result = await (from === "camera" ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options));
  return result.canceled ? null : result.assets[0];
}

export async function pickDocument(from: "camera" | "library" | "file"): Promise<Document | null> {
  if (from !== "file") {
    const image = await pickImage(from);
    if (!image) return null;
    const { uri, data } = await shrink(image, longestSide);
    return { sent: { mediaType: "image/jpeg", data }, uri, name: image.fileName ?? "" };
  }
  const result = await DocumentPicker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: true, base64: true });
  if (result.canceled) return null;
  const { uri, name, size, file } = result.assets[0];
  if ((size ?? 0) > largestPdf) { forget(uri); throw new DocumentError("too_large"); }
  try {
    const bytes = file ? new Uint8Array(await file.arrayBuffer()) : null;
    const data = bytes ? btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join("")) : await new File(uri).base64();
    return { sent: { mediaType: "application/pdf", data }, uri, name };
  } catch { forget(uri); throw new DocumentError("unreadable"); }
}

/** Shows a PDF with what the phone has for it. */
export async function openPdf(uri: string) {
  if (Platform.OS === "android") {
    await IntentLauncher.startActivityAsync("android.intent.action.VIEW", { data: new File(uri).contentUri, type: "application/pdf", flags: 1 /* may read this file */ });
  } else await Sharing.shareAsync(uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf" });
}
