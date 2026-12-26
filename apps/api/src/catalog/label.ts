/**
 * What the lists write in one label, read apart: `DAFALGAN 1000 mg, comprimé pelliculé` or
 * `Dafalgan 500 mg compr.` is the name `Dafalgan` and a dose. The clients fill their dose
 * field from `<number> mg|g|µg` only: anything else stays in the name, where it is read as
 * written, rather than becoming a number that could be wrong.
 */

const number = String.raw`(?:\d{1,3}(?: \d{3})+|\d+(?:[.,]\d+)?)`;
const unit = String.raw`(?:mg|g|kg|µg|μg|ug|mcg|microgrammes?|mikrogramm|ml|l|microlitres?|%|pour cent|pour mille|mmol|ui|u\.i\.|iu|ie|u|unités?|mui|m\.u\.i\.|mu|mbq|gbq|doses?|heures?|h)`;
const amount = String.raw`${number}(?:\s*/\s*${number})*\s*${unit}(?![\p{L}\d])`;
// `5 mg/1,25 mg`, `2 mg/ml`, `200 mg - 245 mg`, `6 microgrammes par dose`: one strength, written in several parts.
const strength = new RegExp(String.raw`(?<![\p{L}\d.,/-])${amount}(?:\s*(?:[/+-]|par|pour)\s*(?:${amount}|${number}|${unit}(?![\p{L}\d])))*`, "iu");
const single = new RegExp(String.raw`^(${number})\s*(mg|g|µg|μg|ug|mcg|microgramm(?:es?|i|o)|mikrogramm)$`, "iu");

/** `1 000 mg` and `2,5 microgrammes` as the clients read them: `1000 mg`, `2.5 µg`. Null when it is not one plain dose. */
export function plainDose(text: string) {
  const [, value, written] = single.exec(text) ?? [];
  if (!value) return null;
  const unitOf = written.toLowerCase();
  return `${value.replaceAll(" ", "").replace(",", ".")} ${/^(?:mi[ck]rogramm|μg|ug)/.test(unitOf) ? "µg" : unitOf}`;
}

/** The strength written in a label, whole, or null. */
export const strengthIn = (label: string) => strength.exec(label)?.[0] ?? null;

const clean = (text: string) => text.replace(/\s+/g, " ").trim().replace(/^[-_/ ]+|[-_/ ]+$/g, "");

// Where the Belgian list starts telling the form, which has its own column: `Avaxim susp. inj. s.c./i.m. ser. préremplie`.
const formTail = /\s(?:\p{Ll}[\p{L}/]*\.|gtts|sirop)(?=[\s(/]|$).*$/u;

/**
 * Splits a label at its strength. `qualifier` tells what may follow a dose and still leave
 * it plain (`ADULTES`, `SANS SUCRE`); it joins the name. Without it, what follows is dropped:
 * the Belgian list ends its labels with the form.
 */
export function nameAndDose(label: string, qualifier?: RegExp): { name: string | null; dose: string | null } {
  const found = strength.exec(label);
  if (!found) return { name: clean(qualifier ? label : label.replace(formTail, "")) || null, dose: null };
  const before = clean(label.slice(0, found.index)), after = clean(label.slice(found.index + found[0].length));
  // `X 25 et 50 microgrammes`: the number before belongs to the strength too.
  const alone = before && !/\d\s*(?:et|ou|à|[-+/])?$/iu.test(before) && (!qualifier || !after || qualifier.test(after));
  const dose = alone ? plainDose(found[0]) : null;
  if (dose) return { name: clean(`${before} ${qualifier ? after : ""}`), dose };
  // A label that starts with its dose, several strengths, a concentration: all of it is the name.
  return { name: clean(qualifier ? label : before ? `${before} ${found[0]}` : label.replace(formTail, "")) || null, dose: null };
}

// Abbreviations longer than two letters that would read as words: units and common laboratory names.
const kept = new Set(["MUI", "BGR", "RPG", "GNR", "HCT"]);
const small = new Set([
  "de", "du", "des", "la", "le", "les", "et", "en", "au", "aux", "a", "pour", "sans", "par", "sur",
  "di", "da", "del", "della", "dei", "e", "ed", "con", "per", "in", "al", "senza",
]);
/** `ABACAVIR ARROW LP` as the Belgian list would write it: `Abacavir Arrow LP`. Short words are mostly abbreviations and stay. */
export const titleCase = (text: string) => text.replace(/\p{Lu}+/gu, (word, at: number) => {
  const lower = word.toLowerCase(), next = text[at + word.length];
  // `D'HEPTAMINOL`, and the small words between two others.
  if ((word.length === 1 && (next === "'" || next === "’")) || (text[at - 1] === " " && next === " " && small.has(lower))) return lower;
  return word.length <= 2 || kept.has(word) ? word : word[0] + lower.slice(1);
});

const taken = String.raw`(?:comprimés?|gélules?|capsules?|sachets?(?:-doses?)?|suppositoires?|ovules?|pastilles?|lyophilisats?|gommes?)(?:\(s\))?`;
const counted = new RegExp(String.raw`^(?:(\d+) )?\D*\bde (\d+) ${taken}\D*$`, "iu");
const sachets = new RegExp(String.raw`^(\d+) sachets?(?:\(s\))?(?:-doses?(?:\(s\))?)?\D*(?: de \d+(?:,\d+)? ?(?:g|mg|ml))?$`, "iu");
const bottle = /^(?:1 )?flacon(?:\(s\))?\D* de (\d+) +ml\D*$/iu;

/**
 * A French pack label as the count the clients read: `plaquette(s) PVC aluminium de 30 comprimé(s)`
 * is `30`, three of them `90 (3 x 30)`, one bottle of 150 ml `150 ml`. Any other number in
 * the label means it says more than that, and it is kept whole.
 */
export function boxCount(label: string) {
  const text = label.replace(/\s+/g, " ").trim();
  const [, boxes, each] = counted.exec(text) ?? [];
  if (each) return boxes && boxes !== "1" ? `${Number(boxes) * Number(each)} (${boxes} x ${each})` : each;
  return sachets.exec(text)?.[1] ?? (bottle.exec(text) ? `${bottle.exec(text)![1]} ml` : text);
}
