import { sql, type SQL } from "drizzle-orm";
import { medicineCatalog } from "../db/schema.js";
import { ch } from "./ch.js";
import { it } from "./it.js";
import { boxCount, nameAndDose, titleCase } from "./label.js";
import { fields, lines, records } from "./text.js";

/** A pack as a list gives it; `sourceKey` names it in that list from one download to the next. */
export type CatalogRow = Omit<typeof medicineCatalog.$inferInsert, "source" | "sourceKey"> & { sourceKey: string };
/** Opens a file of a list, as it downloads. */
export type Open = (url: string) => AsyncIterable<Uint8Array>;

export type Source = {
  /**
   * The rows copied from Supabase that this list replaces. They carry no source: the old
   * imports wrote both countries in one table, told apart only by the shape of the box code.
   * Absent for the lists the old application never had.
   */
  legacy?: SQL;
  /** Time zones of the country: its packs come first for the people who live there. */
  timeZones: string[];
  /** Packs without a name or without a key are left out: nothing could find or refresh them. */
  rows(open: Open, url: string): AsyncIterable<CatalogRow>;
};

const text = (value: string | undefined) => value?.trim() || null;
// The old French import wrote the CIP13 (13 digits) as box code; a Belgian FMD code is one or several GTIN of 14, or absent.
const cip13 = sql`${medicineCatalog.fmdCode} ~ '^[0-9]{13}$'`;

/**
 * The codes a Belgian box may carry: `"05400886030736; 05400886030446"`, between quotes to
 * keep spreadsheets from reading a number. All zeros or all nines stand for "no code yet".
 */
const fmdCodes = (value: string | undefined) => (value ?? "").replace(/["'\x1d]/g, "").split(/[;,\s]+/).filter((code) => code && !/^(0+|9+)$/.test(code));

function isoDate(value: string | undefined) {
  const day = value?.trim() ?? "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(day)) return day;
  const [, d, m, y] = /^(\d{2})[/.-](\d{2})[/.-](\d{4})$/.exec(day) ?? [];
  return y ? `${y}-${m}-${d}` : null;
}

const yes = (value: string | null) => (value === "Oui" ? true : value === "Non" ? false : null);

// `Voie d’administration` and `Voie d'administration` are the same column: headers are compared without accents or punctuation.
const headerKey = (header: string) => header.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

/**
 * Belgium: the packs of the medicines authorised for human use, published by the AFMPS/FAMHP
 * as one CSV with a header. `CTI Extended` numbers each pack of each authorisation.
 */
const be: Source = {
  legacy: sql`${medicineCatalog.source} is null and (${medicineCatalog.fmdCode} is null or not ${cip13})`,
  timeZones: ["Europe/Brussels"],
  async *rows(open, url) {
    let columns: Record<string, number> | undefined, separator = ";";
    for await (const record of records(lines(open(url)))) {
      if (!columns) {
        separator = record.split(";").length >= record.split(",").length ? ";" : ",";
        columns = Object.fromEntries(fields(record, separator).map((header, index) => [headerKey(header), index]));
        // Without these the file is not the one this was written for: better no refresh than an empty list.
        for (const needed of ["nom", "cti_extended"]) if (!(needed in columns)) throw new Error(`column ${needed} is missing`);
        continue;
      }
      const values = fields(record, separator), at = columns;
      const get = (column: string) => text(values[at[column]]);
      const pack = get("cti_extended"), label = get("nom");
      if (!pack || !label) continue;
      const row = {
        ...nameAndDose(label),
        pharmaceuticalForm: get("forme_pharmaceutique"), administrationRoute: get("voie_d_administration"), packaging: get("conditionnement"),
        activeSubstance: get("substance_active"), atcCode: get("code_atc"), cnkCode: get("code_cnk"), marketed: yes(get("commercialise")),
        leafletUrlFr: get("url_notice_fr"), leafletUrlNl: get("url_notice_nl"), leafletUrlDe: get("url_notice_de"), spcUrl: get("url_rcp"),
        rmpSummaryUrlFr: get("url_summary_rmp_fr"), rmpSummaryUrlNl: get("url_summary_rmp_nl"), rmpSummaryUrlDe: get("url_summary_rmp_de"),
        leafletPublishedOn: isoDate(values[at.date_de_derniere_publication_rcp_notice]), leafletApprovedOn: isoDate(values[at.date_de_derniere_approbation_rcp_notice]),
      };
      // A scan gives one code and is looked up as such: a pack sold under several codes is one row per code.
      const [code = null, ...others] = fmdCodes(values[at.code_fmd]);
      yield { ...row, sourceKey: pack, fmdCode: code };
      for (const other of others) yield { ...row, sourceKey: `${pack}/${other}`, fmdCode: other };
    }
    if (!columns) throw new Error("the file is empty");
  },
};

// What may follow a dose in a French name without making it another strength: `ADULTES`, `SANS SUCRE`, `LP`.
const qualifier = /^\p{Lu}[\p{Lu} .'’-]*$/u;

/** `DAFALGAN 1000 mg, comprimé pelliculé`: the form after the comma has its own column, the rest is the name and its dose. */
function frenchName(denomination: string) {
  const [label, ...rest] = denomination.split(", ");
  // `X 15 mg, comprimé + X 45 mg, comprimé`: a pack of several strengths has no dose of its own.
  const { name, dose } = /\d/.test(rest.join(" ")) ? { name: label, dose: null } : nameAndDose(label, qualifier);
  return { name: name && titleCase(name.trim().replace(/POUR CENT/g, "%")), dose };
}

// The note is sometimes written twice, and its accent not always as one character.
const withdrawn = /(?:\s*\(\s*abrog[^)]*\))+/i;

/**
 * France: the public database of medicines (BDPM), tab-separated files without header,
 * joined on the CIS number of the medicine. One row per pack (CIP13).
 */
const fr: Source = {
  legacy: sql`${medicineCatalog.source} is null and ${cip13}`,
  timeZones: [
    "Europe/Paris", "America/Guadeloupe", "America/Martinique", "America/Cayenne", "America/St_Barthelemy", "America/Marigot", "America/Miquelon",
    "Indian/Reunion", "Indian/Mayotte", "Pacific/Noumea", "Pacific/Tahiti", "Pacific/Marquesas", "Pacific/Gambier", "Pacific/Wallis",
  ],
  async *rows(open, url) {
    const file = async function* (name: string) { for await (const line of lines(open(`${url}/${name}`))) if (line) yield line.split("\t"); };
    // Only the active substances count (`SA`): the others are the fractions they are measured in.
    const substances = new Map<string, Set<string>>();
    for await (const [cis, , , substance, , , nature] of file("CIS_COMPO_bdpm.txt")) {
      const name = text(substance);
      if (nature?.trim() === "SA" && name) substances.set(cis, (substances.get(cis) ?? new Set<string>()).add(name));
    }
    const medicines = new Map<string, { name: string | null; dose: string | null; pharmaceuticalForm: string | null; administrationRoute: string | null }>();
    for await (const [cis, name, form, routes] of file("CIS_bdpm.txt")) medicines.set(cis, { ...frenchName(name ?? ""), pharmaceuticalForm: text(form?.replace(/\s+/g, " ")), administrationRoute: text(routes) });
    if (!medicines.size) throw new Error("CIS_bdpm.txt is empty");

    for await (const [cis, cip7, label, state, selling, , code] of file("CIS_CIP_bdpm.txt")) {
      const medicine = medicines.get(cis), sourceKey = text(code);
      // A code of another shape means the columns moved: such rows are left out, and the refresh
      // is refused as too small rather than filled with keys that name nothing.
      if (!sourceKey || !/^\d{13}$/.test(sourceKey) || !medicine?.name) continue;
      const made = substances.get(cis);
      // A pack withdrawn says so in its state, in what its maker declared, or in a note after its label.
      const packaging = label?.replace(withdrawn, "").trim(), sold = `${state} ${selling}`.toLowerCase();
      yield {
        sourceKey, ...medicine, packaging: packaging ? boxCount(packaging) : null, activeSubstance: made ? [...made].join(" / ") : null,
        marketed: /abrogée|arrêt|suspension/.test(sold) || withdrawn.test(label ?? "") ? false : sold === "présentation active déclaration de commercialisation" ? true : null,
        // The columns keep their Belgian names: the short national code (CIP7), and the code a
        // scan of the box gives, which is the CIP13 written as a GTIN of 14 digits.
        cnkCode: text(cip7), fmdCode: `0${sourceKey}`,
      };
    }
  },
};

export const sources: Record<string, Source> = { be, fr, it, ch };

/** The lists in the order their packs are offered: the one of the country the person lives in, then as configured. */
export function sourcesFor(timeZone: string | null | undefined, configured: string[]) {
  const home = configured.find((name) => timeZone && sources[name]?.timeZones.includes(timeZone));
  return home ? [home, ...configured.filter((name) => name !== home)] : configured;
}
