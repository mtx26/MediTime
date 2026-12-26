import { asc, eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { boxCount, nameAndDose, titleCase } from "../src/catalog/label.js";
import { db } from "../src/db/client.js";
import { catalogSources, medicineCatalog } from "../src/db/schema.js";
import { refreshCatalog, type CatalogOptions } from "../src/jobs/catalog.js";
import { app, signedIn } from "./helpers.js";

// The real formats, cut down. Belgium: one UTF-8 CSV with a byte order mark and a header.
const beHeader = "\uFEFFNom;Forme pharmaceutique;Voie d’administration;Conditionnement;CTI Extended;Code CNK;Code FMD;Substance active;Code ATC;URL Notice NL;URL Notice FR;URL RCP;Date de dernière publication RCP/notice;Date de dernière approbation RCP/notice;Commercialisé";
const beRows = [
  'Dafalgan 500 mg compr.;Comprimé;Voie orale;30;100001-01;1234567;"""05400000000017""";Paracétamol 500 mg;N02BE01 Paracetamol;https://be.test/nl;https://be.test/fr;https://be.test/rcp;2026-12-15;10/12/2026;Oui',
  // A separator and a line break inside quotes, no code at all.
  '"Sirop; framboise\n2,5 mg/ml sol.";Sirop;Voie orale;"1 x 100 ml; flacon";100002-01;;;Codéine 2,5 mg/ml;;;;;;',
  // The same pack twice: the last one read is kept.
  "Dupli 10 mg gél.;Gélule;Voie orale;28;100003-01;1111111;;Old;;;;;;",
  'Dupli 10 mg gél.;Gélule;Voie orale;56;100003-01;1111111;"""00000000000000""";New;;;;;;;Non',
  // No key: nothing could refresh it.
  "Orphelin 5 mg compr.;Comprimé;Voie orale;10;;2222222;;X;;;;;;",
  'Deux codes 1 g pdr.;Poudre;Voie orale;2;100004-01;;"""05400886030736; 05400886030446""";Y;;;;;;',
];
const be = (rows = beRows) => [beHeader, ...rows].join("\n") + "\n";

// France: three tab-separated files without header. Two are Latin-1 with CRLF, one is UTF-8.
const latin1 = (text: string) => Buffer.from(text.replaceAll("\n", "\r\n"), "latin1");
const frMedicines = latin1([
  "60002283\tANASTROZOLE ACCORD 1 mg, comprimé pelliculé\tcomprimé pelliculé\torale\tAutorisation active\tProcédure nationale\tCommercialisée\t16/03/2011\t\t\t ACCORD\tNon",
  '69443489\tSTEROGYL 15 "A" 600 000 UI/1,5 ml, solution buvable\tsolution buvable\torale;sublinguale\tAutorisation active\tProcédure nationale\tCommercialisée\t21/03/1997\t\t\t DESMA\tNon',
].join("\n") + "\n");
const frComposition = latin1([
  "60002283\tcomprimé\t42215\tANASTROZOLE\t1,00 mg\tun comprimé\tSA\t1",
  "60002283\tcomprimé\t04442\tANASTROZOLE BASE\t0,90 mg\tun comprimé\tFT\t1",
  "69443489\tsolution\t00001\tERGOCALCIFÉROL\t600 000 UI\tune ampoule\tSA\t1",
  "69443489\tsolution\t00002\tALCOOL\t\tune ampoule\tSA\t2",
].join("\n") + "\n");
const frPackLines = [
  "60002283\t4949729\tplaquette(s) PVC PVDC aluminium de 30 comprimé(s)\tPrésentation active\tDéclaration de commercialisation\t16/03/2011\t3400949497294\toui\t100%\t24,34\t25,36\t1,02\t",
  // The same code twice, then no code, then a medicine the first file does not know.
  "60002283\t4949770\tplaquette(s) de 60 comprimé(s)\tPrésentation active\tDéclaration de commercialisation\t19/09/2011\t3400949497706\toui\t100%\t68,68\t71,44\t2,76\t",
  "60002283\t4949770\tplaquette(s) de 90 comprimé(s) ( abroge\u0301e le 01/10/2024) ( abrogée le 01/10/2024)\tPrésentation active\tDéclaration de commercialisation\t19/09/2011\t3400949497706\toui\t100%\t68,68\t71,44\t2,76\t",
  "60002283\t4949771\tflacon de 10\tPrésentation active\tDéclaration de commercialisation\t19/09/2011\t\toui\t100%\t\t\t\t",
  "99999999\t1234567\tboîte de 1\tPrésentation active\tDéclaration de commercialisation\t01/01/2020\t3400912345678\tnon\t\t\t\t\t",
  "69443489\t3696350\t1 ampoule(s) en verre de 1,5 ml\tPrésentation active\tDéclaration d'arrêt de commercialisation\t30/11/2006\t3400936963504\toui\t65%\t12,81\t13,83\t1,02\tAsthme de l’enfant ; JOURNAL OFFICIEL",
];
const frPacks = (rows = frPackLines) => rows.join("\n") + "\n";

type Files = Record<string, string | Buffer | number>;
const asked: string[] = [];
/** Serves the files in pieces of 7 bytes, cutting lines and accented letters anywhere. A number is an HTTP error. */
const serve = (files: Files): typeof fetch => async (input) => {
  const url = input as string, file = files[url];
  asked.push(url);
  if (file === undefined || typeof file === "number") return new Response(null, { status: file ?? 404 });
  const bytes = Buffer.from(file);
  return new Response(new ReadableStream({
    start(controller) {
      for (let i = 0; i < bytes.length; i += 7) controller.enqueue(new Uint8Array(bytes.subarray(i, i + 7)));
      controller.close();
    },
  }));
};
const frFiles = (packs = frPacks()): Files => ({ "https://fr.test/CIS_bdpm.txt": frMedicines, "https://fr.test/CIS_COMPO_bdpm.txt": frComposition, "https://fr.test/CIS_CIP_bdpm.txt": packs });
const options = (files: Files, extra: Partial<CatalogOptions> = {}): CatalogOptions => ({
  sources: ["be", "fr"], urls: { be: "https://be.test/packs", fr: "https://fr.test" }, refreshDays: 7, retryHours: 6, minRatio: 0.5, timeoutSeconds: 5, fetch: serve(files), ...extra,
});
const day = (n: number, hour = 12) => new Date(Date.UTC(2031, 0, n, hour));
const packs = (source: string) => db.select().from(medicineCatalog).where(eq(medicineCatalog.source, source)).orderBy(asc(medicineCatalog.sourceKey));
const state = async (source: string) => (await db.select().from(catalogSources).where(eq(catalogSources.source, source)))[0];

beforeEach(async () => {
  // Other test files fill the catalog too.
  await db.delete(medicineCatalog);
  await db.delete(catalogSources);
  asked.length = 0;
});

test("a label gives a name, and a dose only when it is one plain dose", () => {
  // Belgium: the form ends the label and has its own column.
  expect(nameAndDose("Dafalgan 500 mg compr.")).toEqual({ name: "Dafalgan", dose: "500 mg" });
  expect(nameAndDose("Dafalgan Forte 1 g compr. efferv.")).toEqual({ name: "Dafalgan Forte", dose: "1 g" });
  expect(nameAndDose("L-Thyroxine Christiaens 25 µg compr.")).toEqual({ name: "L-Thyroxine Christiaens", dose: "25 µg" });
  expect(nameAndDose("Ovamex 0.25 mg/0.5 ml sol. inj. s.c. ser. préremplie")).toEqual({ name: "Ovamex 0.25 mg/0.5 ml", dose: null });
  expect(nameAndDose("Triplixam 5 mg - 1.25 mg - 5 mg compr. pellic.")).toEqual({ name: "Triplixam 5 mg - 1.25 mg - 5 mg", dose: null });
  expect(nameAndDose("Avaxim susp. inj. s.c./i.m. ser. préremplie")).toEqual({ name: "Avaxim", dose: null });
  expect(nameAndDose("Lamivudine Teva Pharma B.V. 150 mg compr. pellic.")).toEqual({ name: "Lamivudine Teva Pharma B.V.", dose: "150 mg" });
  expect(nameAndDose("5 mg Something compr.")).toEqual({ name: "5 mg Something", dose: null });
  // France: what follows a dose may qualify the name.
  const qualifier = /^\p{Lu}[\p{Lu} ]*$/u;
  expect(nameAndDose("DOLIPRANE 1 000 mg ADULTES", qualifier)).toEqual({ name: "DOLIPRANE ADULTES", dose: "1000 mg" });
  expect(nameAndDose("LEVOTHYROX 2,5 microgrammes", qualifier)).toEqual({ name: "LEVOTHYROX", dose: "2.5 µg" });
  expect(nameAndDose("NORPROLAC 25 et 50 microgrammes", qualifier)).toEqual({ name: "NORPROLAC 25 et 50 microgrammes", dose: null });
  expect(nameAndDose("FORMODUAL 200/6 microgrammes par dose", qualifier)).toEqual({ name: "FORMODUAL 200/6 microgrammes par dose", dose: null });
  expect(nameAndDose("CREON 25 000 U", qualifier)).toEqual({ name: "CREON 25 000 U", dose: null });
  expect(titleCase("CHLORHYDRATE D'HEPTAMINOL ARROW LP SANS SUCRE 30 MUI/0,5 ml")).toBe("Chlorhydrate d'Heptaminol Arrow LP sans Sucre 30 MUI/0,5 ml");
});

test("a French pack label becomes a count when it says nothing else", () => {
  expect([
    "plaquette(s) PVC PVDC aluminium de 30 comprimé(s)", "3 pilulier(s) polypropylène de 30 comprimé(s)", "21 plaquettes thermoformées de 1 gélule (plaquette unitaire)",
    "30 sachet(s)-dose(s) papier aluminium", "90 sachet(s) polyéthylène de 2,1 g", "1 flacon(s) en verre brun de 125  ml avec cuillère-mesure",
    "5 ampoule(s) en verre de 5 ml", "1 plaquette(s) de 14 comprimés blancs et 14 comprimés gris", "1 flacon(s) de 125 ml avec cuillère-mesure de 5 ml",
  ].map(boxCount)).toEqual([
    "30", "90 (3 x 30)", "21 (21 x 1)", "30", "90", "125 ml",
    "5 ampoule(s) en verre de 5 ml", "1 plaquette(s) de 14 comprimés blancs et 14 comprimés gris", "1 flacon(s) de 125 ml avec cuillère-mesure de 5 ml",
  ]);
});

test("the Belgian list is read with its quotes, accents and missing codes", async () => {
  expect(await refreshCatalog(db, day(1), options({ "https://be.test/packs": be() }, { sources: ["be"] }))).toEqual({ be: { rows: 5, removed: 0 } });
  const rows = await packs("be");
  expect(rows.map((row) => [row.sourceKey, row.name, row.dose, row.packaging, row.cnkCode, row.fmdCode])).toEqual([
    ["100001-01", "Dafalgan", "500 mg", "30", "1234567", "05400000000017"],
    // A concentration is not a dose the clients can fill in: it stays in the name.
    ["100002-01", "Sirop; framboise 2,5 mg/ml", null, "1 x 100 ml; flacon", null, null],
    // The placeholder code of the list is not a code.
    ["100003-01", "Dupli", "10 mg", "56", "1111111", null],
    // A pack sold under two codes: one row for each, so that a scan of either finds it.
    ["100004-01", "Deux codes", "1 g", "2", null, "05400886030736"],
    ["100004-01/05400886030446", "Deux codes", "1 g", "2", null, "05400886030446"],
  ]);
  expect(rows[0]).toMatchObject({
    pharmaceuticalForm: "Comprimé", administrationRoute: "Voie orale", activeSubstance: "Paracétamol 500 mg", atcCode: "N02BE01 Paracetamol",
    leafletUrlNl: "https://be.test/nl", leafletUrlFr: "https://be.test/fr", leafletUrlDe: null, spcUrl: "https://be.test/rcp",
    leafletPublishedOn: "2026-12-15", leafletApprovedOn: "2026-12-10",
  });
  expect(rows[2].activeSubstance).toBe("New");
  // Sold, no longer sold, and not told.
  expect(rows.map((row) => row.marketed)).toEqual([true, null, false, null, null]);
});

test("the French files are joined, whatever their encoding", async () => {
  expect(await refreshCatalog(db, day(1), options(frFiles(), { sources: ["fr"] }))).toEqual({ fr: { rows: 3, removed: 0 } });
  expect((await packs("fr")).map((row) => [row.sourceKey, row.name, row.dose, row.pharmaceuticalForm, row.administrationRoute, row.packaging, row.activeSubstance, row.cnkCode, row.fmdCode, row.marketed])).toEqual([
    // The box code is what a scan reads: the CIP13 as a GTIN of 14 digits.
    ["3400936963504", 'Sterogyl 15 "A" 600 000 UI/1,5 ml', null, "solution buvable", "orale;sublinguale", "1 ampoule(s) en verre de 1,5 ml", "ERGOCALCIFÉROL / ALCOOL", "3696350", "03400936963504", false],
    ["3400949497294", "Anastrozole Accord", "1 mg", "comprimé pelliculé", "orale", "30", "ANASTROZOLE", "4949729", "03400949497294", true],
    // A pack withdrawn says so after its label: the note is not part of the pack size.
    ["3400949497706", "Anastrozole Accord", "1 mg", "comprimé pelliculé", "orale", "90", "ANASTROZOLE", "4949770", "03400949497706", false],
  ]);
});

test("a refresh updates the packs, removes the vanished ones and replaces the copy from Supabase", async () => {
  // What the migration from Supabase leaves: no source, both countries in one table.
  await db.insert(medicineCatalog).values([
    { name: "Dafalgan", cnkCode: "1234567", fmdCode: "05400000000017" },
    { name: "Old Belgian without code" },
    { name: "ANASTROZOLE ACCORD 1 mg, comprimé pelliculé", cnkCode: "4949729", fmdCode: "3400949497294" },
  ]);
  const files = { "https://be.test/packs": be(), ...frFiles() };
  expect(await refreshCatalog(db, day(1), options(files, { sources: ["be"] }))).toEqual({ be: { rows: 5, removed: 2 } });
  // The French copy waits for its own list.
  expect((await db.select().from(medicineCatalog)).filter((row) => row.source === null).map((row) => row.fmdCode)).toEqual(["3400949497294"]);
  expect(await refreshCatalog(db, day(1), options(files))).toEqual({ fr: { rows: 3, removed: 1 } });
  expect(await db.$count(medicineCatalog)).toBe(8);
  const before = await packs("be");

  const changed = [beRows[0].replace(";30;", ";60;"), beRows[1], "Nouveau 20 mg compr.;Comprimé;Voie orale;10;100009-01;;;Z;;;;;;"];
  expect(await refreshCatalog(db, day(9), options({ ...files, "https://be.test/packs": be(changed) }))).toEqual({ be: { rows: 3, removed: 3 }, fr: { rows: 3, removed: 0 } });
  const after = await packs("be");
  expect(after.map((row) => [row.sourceKey, row.packaging])).toEqual([["100001-01", "60"], ["100002-01", "1 x 100 ml; flacon"], ["100009-01", "10"]]);
  // The same row, not a new one.
  expect(after[0].id).toBe(before[0].id);
  expect(await db.$count(medicineCatalog)).toBe(6);
  expect(await state("be")).toMatchObject({ checkedAt: day(9), refreshedAt: day(9), rows: 3 });
});

test("a fresh list is not downloaded again, a failed one is tried again later", async () => {
  const files = { "https://be.test/packs": be(), ...frFiles() };
  await refreshCatalog(db, day(1), options(files));
  expect(asked).toHaveLength(4);
  // A restart, a second pass, the day before it is due: nothing is asked.
  expect(await refreshCatalog(db, day(1, 13), options(files))).toEqual({});
  expect(await refreshCatalog(db, day(8, 11), options(files))).toEqual({});
  expect(asked).toHaveLength(4);
  // Due, and the server is down: the rows stay, and the next passes leave it alone for a while.
  expect(await refreshCatalog(db, day(8, 12), options({ ...files, "https://be.test/packs": 503 }, { sources: ["be"] }))).toEqual({ be: { failed: "https://be.test/packs answered 503" } });
  expect(await refreshCatalog(db, day(8, 17), options(files, { sources: ["be"] }))).toEqual({});
  expect(await packs("be")).toHaveLength(5);
  expect(await state("be")).toMatchObject({ checkedAt: day(8, 12), refreshedAt: day(1) });
  expect(await refreshCatalog(db, day(8, 18), options(files, { sources: ["be"] }))).toEqual({ be: { rows: 5, removed: 0 } });
  // By hand, the age does not count; no list configured, nothing happens.
  expect(await refreshCatalog(db, day(8, 19), options(files, { sources: ["be"], force: true }))).toEqual({ be: { rows: 5, removed: 0 } });
  expect(await refreshCatalog(db, day(30), options(files, { sources: [] }))).toEqual({});
});

test("a list that fails or looks wrong leaves its rows untouched, and the other list is still read", async () => {
  const files = { "https://be.test/packs": be(), ...frFiles() };
  await refreshCatalog(db, day(1), options(files));
  const held = await db.select().from(medicineCatalog).orderBy(asc(medicineCatalog.id));

  // Far fewer rows than held: a file cut short.
  const short = await refreshCatalog(db, day(9), options({ ...files, "https://be.test/packs": be(beRows.slice(0, 1)) }));
  expect(short).toEqual({ be: { failed: "1 rows read where 5 are held" }, fr: { rows: 3, removed: 0 } });
  // A new format, an empty file, a file missing among the three, an unknown list.
  const header = await refreshCatalog(db, day(20), options({ ...files, "https://be.test/packs": "Name;Pack\nDafalgan;30\n" }, { sources: ["be"] }));
  expect(header).toEqual({ be: { failed: "column nom is missing" } });
  expect(await refreshCatalog(db, day(30), options({ ...files, "https://be.test/packs": "" }, { sources: ["be"] }))).toEqual({ be: { failed: "the file is empty" } });
  const moved = frPackLines.map((line) => line.split("\t").toSpliced(3, 1).join("\t"));
  expect(await refreshCatalog(db, day(30), options({ ...files, "https://fr.test/CIS_CIP_bdpm.txt": frPacks(moved) }, { sources: ["fr"] }))).toEqual({ fr: { failed: "0 rows read where 3 are held" } });
  expect(await refreshCatalog(db, day(40), options({ ...files, "https://fr.test/CIS_COMPO_bdpm.txt": 404 }, { sources: ["fr", "xx"] })))
    .toEqual({ fr: { failed: "https://fr.test/CIS_COMPO_bdpm.txt answered 404" }, xx: { failed: "unknown source" } });

  // Only the French rows changed, when their own refresh passed on day 9.
  const now = await db.select().from(medicineCatalog).orderBy(asc(medicineCatalog.id));
  const unchanged = (rows: typeof held) => rows.map((row) => ({ ...row, updatedAt: row.source === "fr" ? null : row.updatedAt }));
  expect(unchanged(now)).toEqual(unchanged(held));
  expect(await state("be")).toMatchObject({ checkedAt: day(30), refreshedAt: day(1), rows: 5 });
});

test("a search offers each product once, the person's country first, whatever the case", async () => {
  await db.insert(medicineCatalog).values([
    { source: "be", sourceKey: "1", name: "Dafalgan", dose: "500 mg", pharmaceuticalForm: "Comprimé", packaging: "30" },
    { source: "be", sourceKey: "2", name: "Dafalgan", dose: "500 mg", pharmaceuticalForm: "Comprimé", packaging: "30", fmdCode: "05400000000017" },
    { source: "be", sourceKey: "3", name: "Dafalgan", dose: "1 g", pharmaceuticalForm: "Comprimé", packaging: "30" },
    { source: "be", sourceKey: "4", name: "dafalgan Forte", dose: "1 g", pharmaceuticalForm: "Comprimé", packaging: "30" },
    { source: "fr", sourceKey: "5", name: "DAFALGAN CODEINE", pharmaceuticalForm: "comprimé", packaging: "16" },
    { source: "fr", sourceKey: "6", name: "Dafalgan", dose: "500 mg", pharmaceuticalForm: "comprimé", packaging: "16", fmdCode: "03400936730472" },
    // Copied from Supabase, not replaced yet.
    { name: "DAFALGAN ANCIEN" },
  ]);
  const user = await signedIn("search@catalog.test");
  const search = async (q: string) => (await (await app.request(`/api/catalog?q=${q}`, { headers: user.headers })).json()) as { name: string; dose: string | null; packaging: string | null; fmdCode: string | null }[];
  const lives = (timeZone: string) => app.request("/api/me/settings", { method: "PATCH", headers: { ...user.headers, "Content-Type": "application/json" }, body: JSON.stringify({ timeZone }) });
  const shown = async () => (await search("dafal")).map((item) => [item.name, item.dose, item.packaging].join(" "));
  const belgian = ["Dafalgan 1 g 30", "Dafalgan 500 mg 30", "dafalgan Forte 1 g 30"], french = ["Dafalgan 500 mg 16", "DAFALGAN CODEINE  16"];

  // No time zone told yet: the lists in the order of CATALOG_SOURCES.
  expect(await shown()).toEqual([...belgian, ...french, "DAFALGAN ANCIEN  "]);
  await lives("Europe/Paris");
  expect(await shown()).toEqual([...french, ...belgian, "DAFALGAN ANCIEN  "]);
  await lives("Europe/Brussels");
  expect(await shown()).toEqual([...belgian, ...french, "DAFALGAN ANCIEN  "]);
  await lives("America/New_York");
  expect(await shown()).toEqual([...belgian, ...french, "DAFALGAN ANCIEN  "]);
  // Of two packs that read the same, the one whose box can be scanned.
  expect((await search("dafal"))[1].fmdCode).toBe("05400000000017");
});

test("inside a country, the packs sold today come before the others", async () => {
  const pack = { source: "be", pharmaceuticalForm: "Comprimé", packaging: "30" };
  await db.insert(medicineCatalog).values([
    { ...pack, sourceKey: "1", name: "Abc Old", marketed: false },
    { ...pack, sourceKey: "2", name: "Abc Unknown" },
    { ...pack, sourceKey: "3", name: "Abc Sold", marketed: true },
    // The same pack under three authorisations: the one sold is offered, even without a code.
    { ...pack, sourceKey: "4", name: "Abc Twin", marketed: false, fmdCode: "05400000000024" },
    { ...pack, sourceKey: "5", name: "Abc Twin", marketed: true },
    { ...pack, sourceKey: "6", name: "Abc Twin", fmdCode: "05400000000031" },
    { ...pack, source: "fr", sourceKey: "7", name: "Abc France", marketed: true },
  ]);
  const user = await signedIn("sold@catalog.test");
  const found = (await (await app.request("/api/catalog?q=abc", { headers: user.headers })).json()) as { name: string; fmdCode: string | null }[];
  expect(found.map((item) => item.name)).toEqual(["Abc Sold", "Abc Twin", "Abc Unknown", "Abc Old", "Abc France"]);
  expect(found[1].fmdCode).toBeNull();
});

test("a box is found by the code a scan reads on it", async () => {
  await refreshCatalog(db, day(1), options({ "https://be.test/packs": be(), ...frFiles() }));
  const user = await signedIn("scan@catalog.test");
  const scan = async (code: string) => (await (await app.request(`/api/catalog?q=${code}`, { headers: user.headers })).json()) as { name: string; fmdCode: string }[];
  // France: the scanner reads `0` and the CIP13, not the CIP13 printed under the bars.
  expect(await scan("03400949497294")).toMatchObject([{ name: "Anastrozole Accord", fmdCode: "03400949497294", packaging: "30", cnkCode: "4949729" }]);
  expect(await scan("4949729")).toMatchObject([{ fmdCode: "03400949497294" }]);
  // Belgium: either code of a pack that has two.
  expect(await scan("05400886030736")).toMatchObject([{ name: "Deux codes", fmdCode: "05400886030736" }]);
  expect(await scan("05400886030446")).toMatchObject([{ name: "Deux codes", fmdCode: "05400886030446" }]);
});
