import { enabledLanguageCodes } from "@meditime/config";
import { DEFAULT_LANG } from "@meditime/constants";
import i18n, { type ReadCallback } from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";

// One file for each language, and only the one of the page is asked for: together they weigh more than the application.
const files = import.meta.glob<{ default: Record<string, unknown> }>("../../../packages/i18n/src/locales/*/translation.json");
const fileOf = (language: string) => files[`../../../packages/i18n/src/locales/${language}/translation.json`];

const backend = {
  type: "backend" as const,
  init: () => undefined,
  read(language: string, _namespace: string, done: ReadCallback) {
    const file = fileOf(language);
    if (file) file().then((texts) => done(null, texts.default), (error: Error) => done(error, null));
    else done(new Error(`no texts in ${language}`), null);
  },
};

const [, first = ""] = location.pathname.split("/");

/** Done once the texts of the language of the page are there. */
export const ready = i18n
  .use(LanguageDetector)
  .use(backend)
  .use(initReactI18next)
  .init({
    // The language of the address; without one, the choice made on this device, then the browser's.
    ...(enabledLanguageCodes.includes(first) && { lng: first }),
    load: "languageOnly",
    // Every language has every text: another one is only needed for a browser in none of them.
    fallbackLng: (language) => (language && fileOf(language.split("-")[0]) ? [] : [DEFAULT_LANG]),
    detection: { order: ["localStorage", "navigator"], caches: ["localStorage"] },
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
  });

export default i18n;
