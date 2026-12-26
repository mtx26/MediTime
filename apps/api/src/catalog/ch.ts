import { nameAndDose, strengthIn } from "./label.js";
import type { Source } from "./sources.js";
import { elements } from "./text.js";
import { unzip } from "./zip.js";

/**
 * Switzerland: the medicines authorised by Swissmedic, one zip of flat XML files joined on
 * the authorisation number and the sequence (one strength and form of a medicine). A pack
 * is numbered by the authorisation and its pack code: `65831` and `005`.
 */

/** The last digit of a GTIN, from the others: tripled from the right at every other place. */
function checkDigit(digits: string) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) sum += Number(digits[digits.length - 1 - i]) * (i % 2 ? 1 : 3);
  return (10 - (sum % 10)) % 10;
}

/**
 * What a scan of a Swiss box reads: `7680`, the authorisation on five digits, the pack on
 * three and a check digit make its GTIN, written on fourteen digits with a zero in front.
 */
export function swissGtin(authorisation: string, pack: string) {
  const digits = `7680${authorisation.padStart(5, "0")}${pack.padStart(3, "0")}`;
  return `0${digits}${checkDigit(digits)}`;
}

// What a pack counts that the clients read as a number of takes: tablets, capsules, sachets, suppositories…
const taken = new Set(["TABL", "KAP", "DRG", "SAC", "BEU", "SUP"]);
// What may follow a dose in a name and still leave it plain: `Dafalgan 500 mg Odis`.
const qualifier = /^[\p{L} .'’-]+$/u;

/** `112` capsules, `6 x 21` tablets, `200` ml: as the other lists write them. Anything else keeps its unit and its remark. */
function packSize(size: string, unit: string, label: string, remark: string) {
  const [, boxes, each] = /^(\d+)\s*x\s*(\d+)$/iu.exec(size) ?? [];
  const within = /^\(\s*(\d+)\s*x\s*(\d+)\s*\)$/iu.exec(remark);
  if (taken.has(unit) && boxes) return `${Number(boxes) * Number(each)} (${boxes} x ${each})`;
  if (taken.has(unit) && /^\d+$/.test(size)) return within ? `${size} (${within[1]} x ${within[2]})` : size;
  if (unit === "ML" && /^\d+$/.test(size)) return `${size} ml`;
  return [size, label, remark].filter(Boolean).join(" ") || null;
}

export const ch: Source = {
  timeZones: ["Europe/Zurich", "Europe/Vaduz"],
  async *rows(open, url) {
    const chunks: Uint8Array[] = [];
    for await (const chunk of open(url)) chunks.push(chunk);
    const files = unzip(Buffer.concat(chunks));
    const file = (name: string, tag: string) => {
      const read = files.get(name);
      if (!read) throw new Error(`${name} is missing`);
      return elements(read(), tag);
    };

    // Names of the codes, in German: most names of the list are.
    const forms = new Map<string, string>(), units = new Map<string, string>();
    for await (const code of file("OGD-User-Defined-Codes.XML", "UDC")) {
      if (code.SPRACH_CODE !== "D") continue;
      if (code.USER_DEFINED_CODE === "DF") forms.set(code.CODE_VALUE, code.BESCHREIBUNG_2);
      if (code.USER_DEFINED_CODE === "PACKAGE_UNIT") units.set(code.CODE_VALUE, code.BESCHREIBUNG_1);
    }
    // Medicines for people only: the list also holds those for animals.
    const medicines = new Map<string, { pharmaceuticalForm: string | null; atcCode: string | null }>();
    for await (const medicine of file("OGD-Praeparate.XML", "PRAEPARAT")) {
      if (medicine.VERWENDUNG === "HAM") medicines.set(medicine.ZULASSUNGSNUMMER, { pharmaceuticalForm: forms.get(medicine.ARZNEIFORM) || null, atcCode: medicine.ATC_CODE || null });
    }
    if (!medicines.size) throw new Error("OGD-Praeparate.XML is empty");
    const names = new Map<string, { name: string | null; dose: string | null }>();
    for await (const sequence of file("OGD-Sequenzen.XML", "SEQUENZ")) {
      // `Nilotinib Spirig HC 200 mg, Hartkapseln`: the form after the comma has its own column.
      // Older ones end with the strength instead: `Dafalgan, Suppositorien 150 mg`.
      const [head, ...rest] = (sequence.SEQUENZNAME ?? "").split(", ");
      const last = strengthIn(head) ? null : strengthIn(rest.join(", "));
      names.set(`${sequence.ZULASSUNGSNUMMER}/${sequence.SEQUENZNUMMER}`, nameAndDose(last ? `${head} ${last}` : head, qualifier));
    }
    const latin = new Map<string, string>();
    for await (const synonym of file("OGD-Stoff-Synonyme.XML", "SYNONYME")) if (synonym.SYNONYM_CODE === "LN" && !latin.has(synonym.STOFF_ID)) latin.set(synonym.STOFF_ID, synonym.STOFFSYNONYM);
    const substances = new Map<string, Set<string>>();
    for await (const line of file("OGD-Deklarationen.XML", "DEKLARATION")) {
      const key = `${line.ZULASSUNGSNUMMER}/${line.SEQUENZNUMMER}`, substance = latin.get(line.STOFF_ID);
      if (line.STOFFKATEGORIE === "WIRKS" && substance && medicines.has(line.ZULASSUNGSNUMMER)) substances.set(key, (substances.get(key) ?? new Set<string>()).add(substance));
    }

    for await (const pack of file("OGD-Packungen.XML", "PACKUNG")) {
      const authorisation = pack.ZULASSUNGSNUMMER, code = pack.PACKUNGSCODE, sequence = `${authorisation}/${pack.SEQUENZNUMMER}`;
      const medicine = medicines.get(authorisation), named = names.get(sequence);
      // Numbers of another shape mean the fields moved.
      if (!medicine || !named?.name || !/^\d{1,5}$/.test(authorisation ?? "") || !/^\d{1,3}$/.test(code ?? "")) continue;
      const made = substances.get(sequence), number = `${authorisation.padStart(5, "0")}${code.padStart(3, "0")}`;
      yield {
        sourceKey: number, ...named, ...medicine,
        packaging: packSize(pack.PACKUNGSGROESSE ?? "", pack.PACKUNGSEINHEIT ?? "", units.get(pack.PACKUNGSEINHEIT) ?? "", pack.BEMERKUNG_FREITEXT ?? ""),
        activeSubstance: made ? [...made].join(" / ") : null,
        // The national number of the pack, as the CNK and the CIP7 of the other lists.
        cnkCode: number, fmdCode: swissGtin(authorisation, code),
        // The list tells what is authorised, not what is sold: only a withdrawal (`D`) or a suspension (`S`) is known.
        marketed: pack.ZULASSUNGSSTATUS === "D" || pack.ZULASSUNGSSTATUS === "S" ? false : null,
      };
    }
  },
};
