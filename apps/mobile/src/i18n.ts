import "./polyfills";
import { enabledLanguageCodes } from "@meditime/config";
import { translationResources } from "@meditime/i18n";
import { getLocales } from "expo-localization";
import i18n from "i18next";
import { initReactI18next, useTranslation } from "react-i18next";
import { createFormat } from "@meditime/client";
import { useMemo } from "react";
import { storage } from "./storage";

const key = "language";
const phoneLanguage = () => getLocales().map((locale) => locale.languageCode ?? "").find((code) => enabledLanguageCodes.includes(code)) ?? "en";

void i18n.use(initReactI18next).init({
  resources: translationResources,
  lng: phoneLanguage(),
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

/** The language chosen in the application, when it is not the one of the phone. */
export const languageReady = storage.get(key).then(async (chosen) => {
  if (chosen && enabledLanguageCodes.includes(chosen)) await i18n.changeLanguage(chosen);
}, () => undefined);

export async function chooseLanguage(code: string) {
  await i18n.changeLanguage(code);
  await storage.set(key, code);
}

/** Dates and quantities in the language of the application. */
export function useFormat() {
  const { t, i18n: { language } } = useTranslation();
  return useMemo(() => createFormat((name, values) => t(name, values ?? {}), language), [t, language]);
}
