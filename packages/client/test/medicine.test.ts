import { expect, it } from "vitest";
import { addDays, createFormat, stepOf, doseIn, formIn, boxIn, knownOf, withKnown, withForm, draftOf, durationAs, endOf, firstAnswers, leafletUrl, type Medicine, newDraft, readDraft, readLine, schedulesFrom, tabletsOn, today, toLine } from "../src/index";

const medicine: Medicine = { id: "m", name: "Paracétamol", form: "tablet", inPillbox: true, doseMg: 2.5, boxCapacity: 30, stockAlertThreshold: 5, fmdCode: null, stock: -1.5, schedules: [] };

it("reads the strength of the reference list only when it is sure", () => {
  expect(["500 mg", "1 g", "2,5 mg", "50 µg", "500 mg/30 mg", null].map(doseIn)).toEqual(["500", "1000", "2.5", "0.05", "", ""]);
});

it("keeps a negative stock nobody touched, and sends a change as a difference", () => {
  const draft = draftOf(medicine, "fr");
  expect([draft.dose, draft.stock]).toEqual(["2,5", "-1,5"]);
  expect(readDraft(draft, medicine, "fr")).toMatchObject({ stock: -1.5, stockDelta: 0, values: { doseMg: 2.5 } });
  expect(readDraft({ ...draft, stock: "10,5" }, medicine, "fr").stockDelta).toBe(12);
  expect(readDraft({ ...draft, stock: "-2" }, medicine, "fr").values).toBeNull();
});

it("refuses what is not a number, and a medicine without a name", () => {
  const draft = newDraft({ name: "A", dose: "", fmdCode: null });
  expect(readDraft(draft, null, "fr").values).toMatchObject({ doseMg: null, boxCapacity: 0 });
  for (const change of [{ name: " " }, { dose: "0" }, { dose: "abc" }, { box: "1.5" }, { threshold: "-1" }, { stock: "1,234" }]) expect(readDraft({ ...draft, ...change }, null, "fr").values).toBeNull();
});

it("turns everyday answers into schedules", () => {
  const now = today(), due = (answers: Partial<ReturnType<typeof firstAnswers>>) => {
    const { schedules } = schedulesFrom({ ...firstAnswers(), ...answers });
    return Array.from({ length: 7 }, (_, i) => tabletsOn(schedules, addDays(now, i)));
  };
  expect(due({})).toEqual([1, 1, 1, 1, 1, 1, 1]);
  expect(due({ mode: "alternating" })).toEqual([1, 0.5, 1, 0.5, 1, 0.5, 1]);
  expect(due({ mode: "alternating", cycle: [1, 0] })).toEqual([1, 0, 1, 0, 1, 0, 1]);
  expect(due({ mode: "weekdays", byDay: [1, 1, 1, 1, 1, 1, 1] })).toEqual([1, 1, 1, 1, 1, 1, 1]);
  expect(due({ mode: "every", interval: 3, first: addDays(now, 1), duration: { kind: "days", days: "4" } })).toEqual([0, 1, 0, 0, 1, 0, 0]);
  expect(schedulesFrom({ ...firstAnswers(), duration: { kind: "days", days: "0" } }).ended).toBe(false);
});

it("says the same end in another way", () => {
  expect(endOf(durationAs("days", { kind: "until", day: "2027-01-06" }, "2026-12-24"), "2026-12-24")).toBe("2027-01-06");
  expect(endOf({ kind: "until", day: "2026-12-23" }, "2026-12-24")).toBeUndefined();
});

it("gives an interval a first day, and leaves an everyday intake without one", () => {
  const line = toLine({ timeOfDay: "noon", tabletCount: 1, intervalDays: 1, startDate: null, endDate: null }, String);
  expect(readLine(line)?.startDate).toBeNull();
  expect(readLine({ ...line, interval: "2" })?.startDate).toBe(today());
  expect(readLine({ ...line, interval: "0" })).toBeNull();
});

it("opens a leaflet only when it is a web address", () => {
  const item = { fmdCode: "1", leafletUrlFr: "https://a.example/fr", leafletUrlDe: "https://a.example/de", leafletUrlNl: null };
  expect([leafletUrl([item], "1", "de"), leafletUrl([item], "1", "en"), leafletUrl([item], "2", "fr"), leafletUrl([{ ...item, leafletUrlFr: "javascript:alert(1)" }], "1", "fr")]).toEqual(["https://a.example/de", "https://a.example/fr", null, null]);
});

it("counts each form in its own unit, tablets without naming them", () => {
  const format = createFormat((key, values) => `${key}${values ? JSON.stringify(values) : ""}`, "fr");
  expect(format.amount(1.5)).toBe("1½");
  expect(format.amount(5, "syrup")).toBe('units.syrup{"count":5,"amount":"5"}');
  expect(format.quantity(0.5, "tablet")).toBe('units.tablet{"count":1,"amount":"½"}');
  expect(format.intakes([{ intervalDays: 1, tabletCount: 2, startDate: null, endDate: null }], "inhaler")).toBe('units.inhaler{"count":2,"amount":"2"}');
});

it("reads the form the reference list writes in full, and what it means for the pillbox", () => {
  expect(["comprimé pelliculé", "gélule", "solution buvable en gouttes", "sirop", "poudre pour solution buvable en sachet", "suspension pour inhalation", "solution injectable", "dispositif transdermique", "crème", null].map(formIn))
    .toEqual(["tablet", "capsule", "drops", "syrup", "syrup", "inhaler", "injection", "patch", "cream", "tablet"]);
  expect(["Collyre en solution", "Solution pour perfusion", "Comprimé pour suspension buvable", "Poudre pour inhalation en gélule", "Gaz médicinal comprimé", "Nasenspray, Suspension", "Nasentropfen, Lösung"].map(formIn)).toEqual(["drops", "injection", "tablet", "inhaler", "other", "inhaler", "drops"]);
  expect(["Filmtablette", "Injektionslösung in einer Fertigspritze", "Hartkapsel", "Tropfen zum Einnehmen, Lösung", "Lösung zum Einnehmen", "Augensalbe", "transdermales Pflaster", "Pulver zum Einnehmen", "Tablette zur Herstellung einer Suspension zum Einnehmen"].map(formIn))
    .toEqual(["tablet", "injection", "capsule", "drops", "syrup", "cream", "patch", "sachet", "tablet"]);
  expect(["Compressa rivestita con film", "Soluzione iniettabile", "Capsula rigida", "Gocce orali, soluzione", "Sciroppo", "Crema", "Cerotto transdermico", "Granulato", "Granuli in capsule rigide"].map(formIn))
    .toEqual(["tablet", "injection", "capsule", "drops", "syrup", "cream", "patch", "sachet", "capsule"]);
  expect(["Suppositoire", "Vaginalzäpfchen", "Supposta", "Pastille", "Gaz médicinal liquéfié", "Granules", "Granulés", "Lyophilisat oral", " "].map(formIn))
    .toEqual(["suppository", "suppository", "suppository", "other", "other", "other", "sachet", "tablet", "tablet"]);
  expect([boxIn("10", "suppository"), boxIn("4", "other")]).toEqual(["10", ""]);
  expect(withForm({ form: "tablet", inPillbox: true }, "syrup")).toEqual({ form: "syrup", inPillbox: false });
  expect(withForm({ form: "syrup", inPillbox: false }, "capsule").inPillbox).toBe(true);
  expect([boxIn("30", "tablet"), boxIn("84 (3 x 28)", "tablet"), boxIn("150 ml", "syrup"), boxIn("10 ml", "injection"), boxIn("30", "cream"), boxIn("4 g", "sachet"), boxIn(null, "tablet")]).toEqual(["30", "84", "150", "", "", "", ""]);
  const known = knownOf({ name: "Paracétamol", dose: "1 g", fmdCode: "054", packaging: "10", pharmaceuticalForm: "Gélule" });
  expect(known).toEqual({ name: "Paracétamol", dose: "1000", fmdCode: "054", form: "capsule", box: "10" });
  expect(withKnown({ ...newDraft({ name: "Para", dose: "500", fmdCode: null }), box: "16", threshold: "4" }, { ...known, dose: "", box: "" })).toMatchObject({ name: "Paracétamol", dose: "500", box: "16", threshold: "4", form: "capsule", fmdCode: "054" });
});

it("starts and steps a quantity as its form is measured", () => {
  expect(["tablet", "capsule", "syrup", "drops"].map((form) => stepOf(form as "tablet"))).toEqual([0.5, 1, 2.5, 1]);
  expect(firstAnswers().cycle).toEqual([1, 0.5]);
  expect(firstAnswers("syrup")).toMatchObject({ count: 5, cycle: [5, 7.5] });
  expect(firstAnswers("inhaler")).toMatchObject({ count: 1, cycle: [1, 2] });
});
