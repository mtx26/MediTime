import * as Clipboard from "expo-clipboard";
import { useTranslation } from "react-i18next";
import { toast } from "./ui/Toasts";

/** Copies a link and says so. */
export function useCopy() {
  const { t } = useTranslation();
  return (text: string) => void Clipboard.setStringAsync(text).then(() => toast(t("sharing.copied")), () => toast(t("errors.internal_error")));
}
