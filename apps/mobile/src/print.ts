import { File, Paths } from "expo-file-system";
import * as Print from "expo-print";
import { Platform } from "react-native";
import { forget, openPdf } from "./document";

/** Makes a PDF of a page and hands it to what the phone has to show, print or send it. */
export async function sharePdf(html: string, name: string) {
  // A browser (development only) prints the page itself.
  if (Platform.OS === "web") return void window.open(URL.createObjectURL(new Blob([html], { type: "text/html" })));
  const { uri } = await Print.printToFileAsync({ html });
  // The name people see when they keep or send it. A calendar's name may hold anything.
  const file = new File(Paths.cache, `${name.replace(/[^\p{L}\p{N} _-]+/gu, " ").trim().slice(0, 60) || "MediTime"}.pdf`);
  try {
    if (file.exists) file.delete();
    await new File(uri).move(file);
    await openPdf(file.uri);
  } finally {
    // The list of someone's medicines must not stay in the phone's temporary files.
    forget(file.uri);
    forget(uri);
  }
}
