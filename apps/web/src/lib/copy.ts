import { useTranslation } from "react-i18next";
import { toast } from "sonner";

/** Copies a text and says so. */
export function useCopy() {
  const { t } = useTranslation();
  return (text: string, done: string) => void navigator.clipboard.writeText(text).then(() => toast.success(done), () => toast.error(t("errors.internal_error")));
}
