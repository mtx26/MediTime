import { plainDose, titleCase } from "./label.js";
import type { Source } from "./sources.js";
import { fields, lines, records } from "./text.js";

/**
 * Italy: the packs authorised by the AIFA, one CSV with a header. A pack is numbered by its
 * AIC, the nine digits printed on the box. The name is in one column and everything else in a
 * free description: `40 MG COMPRESSE GASTRORESISTENTI- 100X1 COMPRESSE IN BLISTER AL/AL`.
 */

const measure = String.raw`(?:mg|g|kg|mcg|µg|microgramm[io]|milligrammi|ml|l|microlitri|ui|u\.i\.|iu|u|unit[aà]|%|mmol|meq|ora|h|dos[ei]|erogazione|inalazione|spruzzo)`;
const part = String.raw`\d+(?:[.,]\d+)*(?:${measure})?|${measure}`;
// What a strength is written with: numbers, units and the signs between them. A homeopathic
// dilution is a number and a scale (`9K`, `7 CH`, `XMK`); nothing else may be made of letters.
const strengthToken = new RegExp(String.raw`^(?:[/+]|(?:${part})(?:[/+](?:${part}))*)$`, "iu");
const dilutionToken = /^(?:\d+|\d*(?:CH|DH|D|K|LM|TM|[CDLMX]*MK))$/u;
const written = new RegExp(String.raw`(?<![\p{L}])(?:mg|g|kg|mcg|microgramm[io]|milligrammi|ml|l|microlitri|unit[aà]|ora|h|dos[ei]|erogazione|inalazione|spruzzo)(?![\p{L}])`, "giu");
// `30 COMPRESSE IN BLISTER DA 10 MG`: a dose told after the pack, when it is the only one.
const later = /(?<![\d.,/+]\s?)(\d+(?:[.,]\d+)?)\s*(mg|mcg|microgramm[io])(?![\p{L}/])/giu;

const taken = String.raw`(?:compress[ae]|capsul[ae]|bustin[ae]|suppost[ae]|ovul[io]|pastigli[ae]|confett[io]|cpr|cps)`;
const counted = new RegExp(String.raw`(?<![\d.,])(\d+)(?:\s*x\s*(\d+)|\s*\(\s*(\d+)\s*x\s*(\d+)\s*\))?\s*${taken}(?![\p{L}])`, "iu");
const bottle = /flacon[ei]\D*?(?<![\d.,])(\d+)\s*ml(?![\p{L}])/iu;

const container = /^(?:blister|flacon[ei]|flaconcin[oi]|contenitore|astuccio|scatola|tubo|bustin[ae]|fial[ae]|sacc[ah]e?|compress[ae]|capsul[ae]|suppost[ae]|polvere|soluzione|gocce|sciroppo|granulato|crema|gel|collirio|unguento|pomata|gas)$/iu;

/** What the description tells besides the form: the strength it starts with, and how many the box holds. */
export function describe(description: string, homeopathic = false) {
  // Typographic quotes around the first part came out as `?` or `<>` in the export, and a
  // dash often sticks to the unit before it (`100MG- 50 COMPRESSE`).
  const words = description.replace(/[?<>"]/g, " ").replace(/(mg|mcg|g|ml|ui|%)-/giu, "$1 - ").trim().split(/\s+/);
  const partOfStrength = (word: string | undefined) => !!word && (strengthToken.test(word.replace(/,$/, "")) || (homeopathic && dilutionToken.test(word)));
  // `ADULTI 500 MG SUPPOSTE`, `CHRONO 300 MG COMPRESSE`: a word before the strength belongs to
  // the name, unless it only tells what the box is made of.
  const whom = /^\p{L}{3,}$/u.test(words[0] ?? "") && !container.test(words[0]) && partOfStrength(words[1]) ? words.shift()! : "";
  let end = 0;
  while (end < words.length && partOfStrength(words[end])) end++;
  // `100 MG 50 CAPSULE`: the number after the unit already counts what the box holds.
  while (end > 0 && /^\d+$/.test(words[end - 1]) && !homeopathic) end--;
  const lead = words.slice(0, end).join(" ").replace(/[/+, ]+$/, "");
  // A bare number is a count of tablets, not a strength.
  const strength = /^[\d.,\s]*$/.test(lead) ? "" : (homeopathic ? lead : lead.replace(/(\d)\s*(?=\p{L})/gu, "$1 ")).replace(written, (unit) => unit.toLowerCase());
  let rest = (strength ? words.slice(end) : words).join(" "), dose = /[/+]/.test(words[end] ?? "") ? null : plainDose(strength);
  const told = strength ? [] : [...rest.matchAll(later)];
  if (told.length === 1) {
    dose = plainDose(`${told[0][1]} ${told[0][2]}`);
    rest = rest.slice(0, told[0].index).replace(/\s+da\s*$/iu, "") + rest.slice(told[0].index + told[0][0].length);
  }

  const count = counted.exec(rest), volume = bottle.exec(rest);
  // Any other number means the box holds more than one thing: the description is kept as written.
  const alone = (found: RegExpExecArray) => !/\d/.test(rest.slice(0, found.index) + rest.slice(found.index + found[0].length));
  // Kept without the form it starts with, which has its own column.
  let packaging = rest.replace(/^[\s-]+/, "").replace(/^.*?(?:-\s|\s-)/u, "").replace(/^[\s-]+|[\s-]+$/g, "").toLowerCase() || null;
  if (count && alone(count)) {
    const [, total, each, boxes, perBox] = count;
    packaging = boxes ? `${total} (${boxes} x ${perBox})` : each ? `${Number(total) * Number(each)} (${total} x ${each})` : total;
  } else if (volume && alone(volume)) packaging = `${volume[1]} ml`;
  return { whom, strength: dose ? "" : strength, dose, packaging };
}

const sentence = (text: string) => (text === text.toUpperCase() ? text[0] + text.slice(1).toLowerCase() : text);
const known = (value: string | undefined) => { const text = value?.trim(); return !text || text === "N.D." || text === "Non nota" ? null : text; };

export const it: Source = {
  timeZones: ["Europe/Rome"],
  async *rows(open, url) {
    let columns: Record<string, number> | undefined;
    for await (const record of records(lines(open(url)))) {
      const values = fields(record, ";");
      if (!columns) {
        columns = Object.fromEntries(values.map((header, index) => [header.trim().toLowerCase(), index]));
        // Without these the file is not the one this was written for: better no refresh than an empty list.
        for (const needed of ["codice_aic", "denominazione", "descrizione"]) if (!(needed in columns)) throw new Error(`column ${needed} is missing`);
        continue;
      }
      const at = columns, get = (column: string) => known(values[at[column]]);
      const aic = get("codice_aic"), denomination = get("denominazione");
      // A number of another shape means the columns moved.
      if (!aic || !/^\d{9}$/.test(aic) || !denomination) continue;
      const { whom, strength, dose, packaging } = describe(get("descrizione") ?? "", get("tipo_procedura") === "Omeopatico");
      const form = get("forma");
      yield {
        sourceKey: aic,
        // One plain dose fills the dose; any other strength stays in the name, as written.
        name: [titleCase(denomination), whom && titleCase(whom.toUpperCase()), strength].filter(Boolean).join(" "), dose,
        pharmaceuticalForm: form && sentence(form), packaging, activeSubstance: get("pa_associati"), atcCode: get("codice_atc"),
        // The national code of the pack, as the CNK and the CIP7 of the other lists.
        cnkCode: aic,
        // The list tells what is authorised, not what is sold: only a suspension is known.
        marketed: get("stato_amministrativo") === "Sospesa" ? false : null,
      };
    }
    if (!columns) throw new Error("the file is empty");
  },
};
