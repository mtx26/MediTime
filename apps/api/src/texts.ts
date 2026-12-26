import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Texts the server itself writes: e-mails and the agenda feed. They live with those of the apps. */
export const languages = ["en", "fr", "de", "es", "it", "pt", "ru", "ja", "zh"] as const;
export type Language = (typeof languages)[number];

const locales = Object.fromEntries(languages.map((language) => [
  language,
  JSON.parse(readFileSync(fileURLToPath(new URL(`../../../packages/i18n/src/locales/${language}/translation.json`, import.meta.url).href), "utf8")),
])) as Record<Language, Record<"server" | "units" | "calendar_list" | "widgets", Record<string, string>>>;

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

/** `Ce soir`, and what stands for the medicines when their names are hidden. */
export function momentIn(language: Language, moment: string) {
  const title = locales[language].calendar_list[`when_${moment}`];
  return { title: title.charAt(0).toLocaleUpperCase(language) + title.slice(1), medicines: locales[language].widgets.hidden };
}

/** What to take at once: the same, with the fractions people cut tablets into (`1½`). */
export function doseIn(language: Language, count: number, form: string): string {
  const whole = Math.floor(count), fraction = { 25: "¼", 33: "⅓", 50: "½", 67: "⅔", 75: "¾" }[Math.round((count - whole) * 100)];
  return form === "tablet" && fraction ? `${whole || ""}${fraction}` : amountIn(language, count, form);
}

/**
 * A quantity as the apps write it: tablets are counted without their name, as they always
 * were (`4`); the other forms say their unit (`40 ml`, `2 bouffées`).
 */
export function amountIn(language: Language, count: number, form: string): string {
  const amount = new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(count);
  if (form === "tablet") return amount;
  const units = locales[language].units;
  const text = units[`${form}_${new Intl.PluralRules(language).select(Math.ceil(count))}`] ?? units[`${form}_other`];
  return text.replace("{{amount}}", amount);
}
