import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Texts the server itself writes: e-mails and the agenda feed. They live with those of the apps. */
export const languages = ["en", "fr", "de", "es", "it", "pt", "ru", "ja", "zh"] as const;
export type Language = (typeof languages)[number];

const locales = Object.fromEntries(languages.map((language) => [
  language,
  JSON.parse(readFileSync(fileURLToPath(new URL(`../../../packages/i18n/src/locales/${language}/translation.json`, import.meta.url).href), "utf8")),
])) as Record<Language, { server: Record<string, string> }>;

export const toLanguage = (text: string | undefined): Language => languages.find((language) => language === text) ?? "en";

/** First language of a browser: `fr-BE,fr;q=0.9`. */
export const preferredLanguage = (header: string | null | undefined): Language => toLanguage(header?.split(/[-,;]/)[0].trim().toLowerCase());

export type Texts = (key: string, values?: Record<string, string>) => string;
export const textsIn = (language: Language): Texts => (key, values = {}) =>
  locales[language].server[key].replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name] ?? "");

/**
 * A link sent by the server tells which language to write in: every page of the site starts
 * with it, and the addresses of the mobile application carry it as `lang`.
 */
export function languageOf(url: string): Language {
  const { searchParams, href } = new URL(url);
  const page = new URL(searchParams.get("callbackURL") ?? href, href);
  return toLanguage(page.searchParams.get("lang") ?? page.pathname.split("/")[1]);
}
