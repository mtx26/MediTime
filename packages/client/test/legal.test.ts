import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type LegalName, legalTexts } from "../src/legal";

type Texts = { [key: string]: string | Texts };
const read = (language: string) => JSON.parse(readFileSync(new URL(`../../i18n/src/locales/${language}/translation.json`, import.meta.url), "utf8")) as Texts;
const leaves = (texts: Texts, at = ""): string[] => Object.entries(texts).flatMap(([key, value]) => (typeof value === "string" ? [at + key] : leaves(value, `${at}${key}.`)));

/** Every key the pages show, written as in the translation files. */
const shown = (name: LegalName) => ["label", "title", "last_update", ...legalTexts[name].flatMap((blocks, i) => [
  "title", ...blocks.flatMap((block) => (block === "contact" ? [] : "title" in block ? [block.title] : "text" in block ? [block.text] : block.list)),
].map((key) => `section${i + 1}.${key}`))];

// A sentence missing in one language would show its key; one that is not listed would never be read.
describe.each(["fr", "en", "de", "es", "it", "pt", "ru", "ja", "zh"])("legal texts in %s", (language) => {
  it.each(["privacy", "terms"] as const)("%s has exactly what the pages show", (name) => {
    expect(leaves(read(language)[name] as Texts).sort()).toEqual(shown(name).sort());
  });
});
