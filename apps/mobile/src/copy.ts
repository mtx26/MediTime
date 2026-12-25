import * as Clipboard from "expo-clipboard";
import { useTranslation } from "react-i18next";
import { toast } from "./ui/Toasts";

/** Copies a text and says so: a link, unless told otherwise. */
export function useCopy() {
  const { t } = useTranslation();
  return (text: string, done = t("sharing.copied")) => void Clipboard.setStringAsync(text).then(() => toast(done), () => toast(t("errors.internal_error")));
}
