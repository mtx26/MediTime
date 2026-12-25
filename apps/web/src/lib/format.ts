import { createFormat, type Form } from "@meditime/client";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

/** Dates and quantities in the language of the page. */
export function useFormat() {
  const { t, i18n } = useTranslation();
  return useMemo(() => createFormat((key, values) => t(key, values ?? {}), i18n.language), [t, i18n.language]);
}

/** The unit of a form after a number: `comprimés`. German keeps the capital of its nouns. */
export function useUnitSuffix() {
  const { i18n } = useTranslation();
  const format = useFormat();
  return (form: Form) => (i18n.language === "de" ? format.unit(form) : format.unit(form).toLocaleLowerCase(i18n.language));
}
