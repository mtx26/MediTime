import { crc32, deflateRawSync } from "node:zlib";
import { asc, eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { swissGtin } from "../src/catalog/ch.js";
import { describe } from "../src/catalog/it.js";
import { unzip } from "../src/catalog/zip.js";
import { db } from "../src/db/client.js";
import { catalogSources, medicineCatalog } from "../src/db/schema.js";
import { refreshCatalog, type CatalogOptions } from "../src/jobs/catalog.js";
import { app, signedIn } from "./helpers.js";

type Files = Record<string, string | Buffer | number>;
/** Serves the files in pieces of 7 bytes, cutting lines and letters anywhere. A number is an HTTP error. */
const serve = (files: Files): typeof fetch => async (input) => {
  const file = files[input as string];
  if (file === undefined || typeof file === "number") return new Response(null, { status: file ?? 404 });
  const bytes = Buffer.from(file);
  return new Response(new ReadableStream({
    start(controller) {
      for (let i = 0; i < bytes.length; i += 7) controller.enqueue(new Uint8Array(bytes.subarray(i, i + 7)));
      controller.close();
    },
  }));
};
const options = (source: string, file: string | Buffer | number, extra: Partial<CatalogOptions> = {}): CatalogOptions => ({
  sources: [source], urls: { [source]: "https://list.test/file" }, refreshDays: 7, retryHours: 6, minRatio: 0.5, timeoutSeconds: 5, fetch: serve({ "https://list.test/file": file }), ...extra,
});
const day = (n: number) => new Date(Date.UTC(2031, 0, n, 12));
const packs = (source: string) => db.select().from(medicineCatalog).where(eq(medicineCatalog.source, source)).orderBy(asc(medicineCatalog.sourceKey));
const shown = async (source: string) => (await packs(source)).map((row) => [row.sourceKey, row.name, row.dose, row.pharmaceuticalForm, row.packaging, row.fmdCode, row.marketed]);

beforeEach(async () => {
  await db.delete(medicineCatalog);
  await db.delete(catalogSources);
});

// Italy: one CSV with a header, in capitals, where a `?` stands for the typographic quotes lost by the export.
const itHeader = "CODICE_AIC;COD_FARMACO;COD_CONFEZIONE;DENOMINAZIONE;DESCRIZIONE;CODICE_DITTA;RAGIONE_SOCIALE;STATO_AMMINISTRATIVO;TIPO_PROCEDURA;FORMA;CODICE_ATC;PA_ASSOCIATI;LINK";
const itRow = (aic: string, name: string, description: string, form: string, { state = "Autorizzata", procedure = "Procedura Nazionale", substance = "N.D." } = {}) =>
  `${aic};${aic.slice(0, 6)};${aic.slice(6)};${name};${description};1;DITTA S.P.A.;${state};${procedure};${form};A02BC04;${substance};`;
const itRows = [
  itRow("029828011", "PARIET", "10 MG COMPRESSE GASTRORESISTENTI- 56 COMPRESSE IN BLISTER AL/AL", "Compressa gastroresistente", { substance: "RABEPRAZOLO SODICO" }),
  itRow("035367515", "LUCEN", "40 MG COMPRESSE GASTRORESISTENTI- 100X1 COMPRESSE IN BLISTER AL/AL", "Compressa gastroresistente"),
  itRow("041661618", "SEVITREX", "40 MG/10MG/25 MG COMPRESSE RIVESTITE CON FILM- 14 COMPRESSE IN BLISTER PA/AL/PVC/AL", "Compressa rivestita con film"),
  itRow("012745028", "TACHIPIRINA", "BAMBINI 250 MG SUPPOSTE- 10 SUPPOSTE", "Supposta"),
  itRow("012745030", "TACHIPIRINA", "NEONATI 62, 5 MG SUPPOSTE- 10 SUPPOSTE", "Supposta"),
  itRow("012745093", "TACHIPIRINA", "?120 MG/5 ML SCIROPPO? FLACONE IN PET DA 120 ML CON SIRINGA DOSATRICE", "Sciroppo"),
  itRow("038115012", "TORASEMIDE MYLAN GENERICS", "30 COMPRESSE IN BLISTER PVC/PVDC/AL DA 10 MG", "Compressa", { state: "Sospesa" }),
  itRow("045847833", "ARNICA MONTANA", "9K GRANULI- 1 CONTENITORE MONODOSE IN PP DA 1 G", "Non nota", { procedure: "Omeopatico" }),
  // The same pack twice, then one without its number.
  itRow("016242152", "BENAGOL", "PASTIGLIE GUSTO ARANCIA - 24 PASTIGLIE", "Pastiglia"),
  itRow("016242152", "BENAGOL", "PASTIGLIE GUSTO ARANCIA - 36 PASTIGLIE", "PASTIGLIA"),
  itRow("", "SENZA CODICE", "10 MG COMPRESSE- 10 COMPRESSE", "Compressa"),
];
const it = (rows = itRows) => [itHeader, ...rows].join("\n") + "\n";

test("an Italian description gives a strength and a pack size, or neither", () => {
  expect(describe("5 MG - COMPRESSA - USO ORALE - BLISTER (ALU/ALU) - 28 COMPRESSE")).toEqual({ whom: "", strength: "", dose: "5 mg", packaging: "28" });
  expect(describe("1000MG - COMPRESSA RIVESTITA CON FILM - USO ORALE - BLISTER (PVC/ALU)- 180 (3 X 60) COMPRESSE")).toMatchObject({ dose: "1000 mg", packaging: "180 (3 x 60)" });
  expect(describe("CHRONO 300 MG COMPRESSE A RILASCIO PROLUNGATO- BLISTER DA 30 COMPRESSE")).toEqual({ whom: "CHRONO", strength: "", dose: "300 mg", packaging: "30" });
  expect(describe("100 MCG/ORA CEROTTI TRANSDERMICI- 16 CEROTTI IN BUSTINA")).toEqual({ whom: "", strength: "100 mcg/ora", dose: null, packaging: "16 cerotti in bustina" });
  expect(describe("100 MG 50 CAPSULE RIGIDE IN BLISTER ALLUMINIO/PVC")).toMatchObject({ dose: "100 mg", packaging: "50" });
  // What the box is made of is not part of the name, and a count is not a strength.
  expect(describe("BLISTER 0,25 MG 84 COMPRESSE")).toMatchObject({ whom: "", strength: "", dose: "0.25 mg", packaging: "84" });
  expect(describe("60 COMPRESSE IN BLISTER")).toEqual({ whom: "", strength: "", dose: null, packaging: "60" });
  // Two doses told after the pack: neither is taken.
  expect(describe("24 COMPRESSE DA 1,5 MG DI ESTRADIOLO E 3,75 MG DI NOMEGESTROLO")).toMatchObject({ dose: null, packaging: "24 compresse da 1,5 mg di estradiolo e 3,75 mg di nomegestrolo" });
  expect(describe("7 CH GRANULI- 1 CONTENITORE MULTIDOSE DA 4 G (80 GRANULI)", true)).toMatchObject({ strength: "7 CH", dose: null });
});

test("the Italian list is read, without a code for the scanner", async () => {
  expect(await refreshCatalog(db, day(1), options("it", it()))).toEqual({ it: { rows: 9, removed: 0 } });
  expect(await shown("it")).toEqual([
    // A dose that cannot be read for sure stays in the name, as written.
    ["012745028", "Tachipirina Bambini", "250 mg", "Supposta", "10", null, null],
    ["012745030", "Tachipirina Neonati 62, 5 mg", null, "Supposta", "10", null, null],
    ["012745093", "Tachipirina 120 mg/5 ml", null, "Sciroppo", "120 ml", null, null],
    ["016242152", "Benagol", null, "Pastiglia", "36", null, null],
    ["029828011", "Pariet", "10 mg", "Compressa gastroresistente", "56", null, null],
    ["035367515", "Lucen", "40 mg", "Compressa gastroresistente", "100 (100 x 1)", null, null],
    // A suspended authorisation is the only thing the list tells about what is sold.
    ["038115012", "Torasemide Mylan Generics", "10 mg", "Compressa", "30", null, false],
    ["041661618", "Sevitrex 40 mg/10 mg/25 mg", null, "Compressa rivestita con film", "14", null, null],
    ["045847833", "Arnica Montana 9K", null, null, "1 contenitore monodose in pp da 1 g", null, null],
  ]);
  const [pariet] = (await packs("it")).filter((row) => row.name === "Pariet");
  expect(pariet).toMatchObject({ cnkCode: "029828011", atcCode: "A02BC04", activeSubstance: "RABEPRAZOLO SODICO" });

  // A pack is found by its name or by the AIC printed on the box.
  const user = await signedIn("italy@catalog.test");
  const search = async (q: string) => ((await (await app.request(`/api/catalog?q=${q}`, { headers: user.headers })).json()) as { name: string }[]).map((item) => item.name);
  expect(await search("029828011")).toEqual(["Pariet"]);
  expect(await search("tachip")).toEqual(["Tachipirina 120 mg/5 ml", "Tachipirina Bambini", "Tachipirina Neonati 62, 5 mg"]);

  // A refresh updates, removes what vanished, and refuses a file cut short or in another format.
  expect(await refreshCatalog(db, day(9), options("it", it([itRows[0].replace("56 COMPRESSE", "28 COMPRESSE"), ...itRows.slice(1, 6)])))).toEqual({ it: { rows: 6, removed: 3 } });
  expect((await packs("it")).find((row) => row.name === "Pariet")).toMatchObject({ id: pariet.id, packaging: "28" });
  expect(await refreshCatalog(db, day(20), options("it", it(itRows.slice(0, 2))))).toEqual({ it: { failed: "2 rows read where 6 are held" } });
  expect(await refreshCatalog(db, day(30), options("it", "AIC;NOME\n1;X\n"))).toEqual({ it: { failed: "column codice_aic is missing" } });
  expect(await refreshCatalog(db, day(40), options("it", 500))).toEqual({ it: { failed: "https://list.test/file answered 500" } });
  expect(await packs("it")).toHaveLength(6);
});

// Switzerland: a zip of XML files written on one line, joined on the authorisation number and the sequence.
const xml = (root: string, tag: string, records: Record<string, string>[]) => `<?xml version="1.0" encoding="utf-8"?><n0:${root} xmlns:n0="http://ccsap.bit.admin.ch/SWISSMEDIC/LIMS_HMIT_KHZ">${
  records.map((record) => `<${tag}>${Object.entries(record).map(([field, value]) => (value ? `<${field}>${value}</${field}>` : `<${field}/>`)).join("")}</${tag}>`).join("")}</n0:${root}>`;
const code = (kind: string, value: string, language: string, short: string, long = "") => ({ SYSTEM_CODE: "", USER_DEFINED_CODE: kind, CODE_VALUE: value, SPRACH_CODE: language, BESCHREIBUNG_1: short, BESCHREIBUNG_2: long, BESCHREIBUNG_LANG: "" });
const medicine = (use: string, number: string, form: string) => ({ VERWENDUNG: use, ZULASSUNGSNUMMER: number, PRAEPARATENAME: "x", ARZNEIFORM: form, ATC_CODE: "N02BE01", ZULASSUNGSSTATUS: "Z" });
const sequence = (number: string, n: string, name: string) => ({ ZULASSUNGSNUMMER: number, SEQUENZNUMMER: n, ZULASSUNGSSTATUS: "Z", WIDERRUF_VERZICHT_DATUM: "", SEQUENZNAME: name });
const pack = (number: string, n: string, packCode: string, size: string, unit: string, remark = "", status = "Z") =>
  ({ ZULASSUNGSNUMMER: number, SEQUENZNUMMER: n, PACKUNGSCODE: packCode, ZULASSUNGSSTATUS: status, BEMERKUNG_FREITEXT: remark, PACKUNGSGROESSE: size, PACKUNGSEINHEIT: unit, WIDERRUF_VERZICHT_DATUM: "" });
const substance = (number: string, n: string, id: string, category: string) => ({ ZULASSUNGSNUMMER: number, SEQUENZNUMMER: n, STOFF_ID: id, STOFFKATEGORIE: category, MENGE: "500", MENGEN_EINHEIT: "MG" });
const chPacks = [
  pack("65831", "1", "5", "20", "TABL"),
  pack("65831", "1", "12", "6 x 21", "TABL"),
  pack("65831", "1", "7", "100", "TABL", "(4x25)", "D"),
  pack("65831", "2", "20", "200", "ML"),
  pack("29349", "1", "45", "10", "AMP", "à 2 ml"),
  pack("667", "1", "6", "30", "SAC"),
  // A medicine for animals, and a sequence the list does not know.
  pack("67606", "1", "4", "50", "ML"),
  pack("65831", "9", "1", "10", "TABL"),
];
const chFiles = (packsOf = chPacks): Record<string, string> => ({
  "OGD-User-Defined-Codes.XML": xml("SMC_Udc", "UDC", [
    code("DF", "FILM", "D", "", "Filmtablette"), code("DF", "FILM", "F", "", "Comprimé pelliculé"), code("DF", "LSIN", "D", "", "Injektionslösung"), code("DF", "GRAL", "D", "", "Granulat"),
    code("PACKAGE_UNIT", "TABL", "D", "Tablette(n)"), code("PACKAGE_UNIT", "AMP", "D", "Ampulle(n)"), code("PACKAGE_UNIT", "AMP", "F", "ampoule(s)"), code("PACKAGE_UNIT", "ML", "D", "ml"),
  ]),
  "OGD-Praeparate.XML": xml("SMC_Praeparat", "PRAEPARAT", [medicine("HAM", "65831", "FILM"), medicine("HAM", "29349", "LSIN"), medicine("HAM", "667", "GRAL"), medicine("TAM", "67606", "LSIN")]),
  "OGD-Sequenzen.XML": xml("SMC_Sequenz", "SEQUENZ", [
    sequence("65831", "1", "Dafalgan 500 mg, Filmtabletten"), sequence("65831", "2", "Co-Dafalgan 500 mg/30 mg, Sirup für Kinder &amp; Erwachsene"),
    sequence("29349", "1", "Aranesp 30 Mikrogramm, Injektionslösung"), sequence("667", "1", "Broncho-Vaxom enfants, sachets 3,5 mg"), sequence("67606", "1", "Dexafast ad us. vet., Injektionslösung"),
  ]),
  "OGD-Stoff-Synonyme.XML": xml("SMC_Synonyme", "SYNONYME", [
    { STOFF_ID: "A1", SYNONYM_CODE: "LN", LAUFENDE_NR: "001", STOFFSYNONYM: "paracetamolum" }, { STOFF_ID: "A1", SYNONYM_CODE: "DE", LAUFENDE_NR: "001", STOFFSYNONYM: "Paracetamol" },
    { STOFF_ID: "B2", SYNONYM_CODE: "LN", LAUFENDE_NR: "001", STOFFSYNONYM: "codeini phosphas" }, { STOFF_ID: "C3", SYNONYM_CODE: "LN", LAUFENDE_NR: "001", STOFFSYNONYM: "aqua" },
  ]),
  "OGD-Deklarationen.XML": xml("SMC_Deklaration", "DEKLARATION", [substance("65831", "1", "A1", "WIRKS"), substance("65831", "1", "C3", "HILFS"), substance("65831", "2", "A1", "WIRKS"), substance("65831", "2", "B2", "WIRKS")]),
  "OGD-Packungen.XML": xml("SMC_Packung", "PACKUNG", packsOf),
});
/** A zip archive as any tool writes one; the files named in `stored` are not compressed. */
function zip(files: Record<string, string>, stored: string[] = []) {
  const local: Buffer[] = [], directory: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = Buffer.from(content), data = stored.includes(name) ? raw : deflateRawSync(raw), title = Buffer.from(name);
    const header = Buffer.alloc(30), entry = Buffer.alloc(46);
    header.writeUInt32LE(0x04034b50, 0); header.writeUInt16LE(20, 4); header.writeUInt16LE(stored.includes(name) ? 0 : 8, 8);
    header.writeUInt32LE(crc32(raw), 14); header.writeUInt32LE(data.length, 18); header.writeUInt32LE(raw.length, 22); header.writeUInt16LE(title.length, 26);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 6); header.copy(entry, 10, 8, 30); entry.writeUInt32LE(offset, 42);
    local.push(header, title, data);
    directory.push(entry, title);
    offset += 30 + title.length + data.length;
  }
  const end = Buffer.alloc(22), count = Object.keys(files).length, size = directory.reduce((sum, part) => sum + part.length, 0);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(size, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, ...directory, end]);
}

test("a zip archive is read with what Node has", async () => {
  const text = "é".repeat(50_000), files = unzip(zip({ "a.txt": text, "b/c.txt": "stored" }, ["b/c.txt"]));
  const read = async (name: string) => { const parts: Uint8Array[] = []; for await (const part of files.get(name)!()) parts.push(part); return Buffer.concat(parts).toString(); };
  expect([...files.keys()]).toEqual(["a.txt", "b/c.txt"]);
  expect(await read("a.txt")).toBe(text);
  expect(await read("b/c.txt")).toBe("stored");
  expect(() => unzip(Buffer.from("not a zip"))).toThrow("not a zip archive");
});

test("the Swiss list is read from its zip, with the code a scan reads", async () => {
  // The number Refdata publishes as an example.
  expect(swissGtin("29349", "45")).toBe("07680293490455");
  expect(await refreshCatalog(db, day(1), options("ch", zip(chFiles(), ["OGD-Sequenzen.XML"])))).toEqual({ ch: { rows: 6, removed: 0 } });
  expect(await shown("ch")).toEqual([
    // Numbers are written without their leading zeros in the list, and with them on the box; some names end with the strength, after the form.
    ["00667006", "Broncho-Vaxom enfants", "3.5 mg", "Granulat", "30", "07680006670068", null],
    ["29349045", "Aranesp", "30 µg", "Injektionslösung", "10 Ampulle(n) à 2 ml", "07680293490455", null],
    ["65831005", "Dafalgan", "500 mg", "Filmtablette", "20", "07680658310053", null],
    // No longer authorised: kept, and known as not sold.
    ["65831007", "Dafalgan", "500 mg", "Filmtablette", "100 (4 x 25)", "07680658310077", false],
    ["65831012", "Dafalgan", "500 mg", "Filmtablette", "126 (6 x 21)", "07680658310121", null],
    ["65831020", "Co-Dafalgan 500 mg/30 mg", null, "Filmtablette", "200 ml", "07680658310206", null],
  ]);
  const rows = await packs("ch");
  expect(rows.map((row) => row.activeSubstance)).toEqual([null, null, "paracetamolum", "paracetamolum", "paracetamolum", "paracetamolum / codeini phosphas"]);
  expect(rows[2]).toMatchObject({ cnkCode: "65831005", atcCode: "N02BE01" });

  // Someone in Switzerland sees these packs first, and finds a box by its scanned code.
  await db.insert(medicineCatalog).values({ source: "be", sourceKey: "1", name: "Dafalgan", dose: "1 g", marketed: true });
  const user = await signedIn("swiss@catalog.test");
  const search = async (q: string) => ((await (await app.request(`/api/catalog?q=${q}`, { headers: user.headers })).json()) as { name: string; dose: string; packaging: string }[]).map((item) => `${item.name} ${item.dose} ${item.packaging}`);
  expect((await search("dafalgan"))[0]).toBe("Dafalgan 1 g null");
  await app.request("/api/me/settings", { method: "PATCH", headers: { ...user.headers, "Content-Type": "application/json" }, body: JSON.stringify({ timeZone: "Europe/Zurich" }) });
  expect(await search("dafalgan")).toEqual(["Dafalgan 500 mg 126 (6 x 21)", "Dafalgan 500 mg 20", "Dafalgan 500 mg 100 (4 x 25)", "Dafalgan 1 g null"]);
  expect(await search("07680658310053")).toEqual(["Dafalgan 500 mg 20"]);

  // A refresh updates, removes what vanished, and refuses an archive cut short, incomplete or that is not one.
  expect(await refreshCatalog(db, day(9), options("ch", zip(chFiles([pack("65831", "1", "5", "30", "TABL"), ...chPacks.slice(1, 4)]))))).toEqual({ ch: { rows: 4, removed: 2 } });
  expect((await packs("ch")).find((row) => row.sourceKey === "65831005")).toMatchObject({ id: rows[2].id, packaging: "30" });
  expect(await refreshCatalog(db, day(20), options("ch", zip(chFiles(chPacks.slice(0, 1)))))).toEqual({ ch: { failed: "1 rows read where 4 are held" } });
  const incomplete = Object.fromEntries(Object.entries(chFiles()).filter(([name]) => name !== "OGD-Sequenzen.XML"));
  expect(await refreshCatalog(db, day(30), options("ch", zip(incomplete)))).toEqual({ ch: { failed: "OGD-Sequenzen.XML is missing" } });
  expect(await refreshCatalog(db, day(40), options("ch", "<html>maintenance</html>"))).toEqual({ ch: { failed: "not a zip archive" } });
  expect(await packs("ch")).toHaveLength(4);
});
