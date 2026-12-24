import { createFormat } from "@meditime/client";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

/** Dates and quantities in the language of the page. */
export function useFormat() {
  const { t, i18n } = useTranslation();
  return useMemo(() => createFormat((key, values) => t(key, values ?? {}), i18n.language), [t, i18n.language]);
}
