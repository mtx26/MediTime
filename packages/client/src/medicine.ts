import { addDays, type Day, daysBetween, type Schedule, today, weekDays } from "./days";
import type { createFormat } from "./format";
import { parseTablets } from "./intakes";

/** What a person fills in about a medicine, and what is made of it. */

/** In the order of a day. One with no intake is never shown. */
export const timesOfDay = ["morning", "noon", "afternoon", "evening", "bedtime"] as const;
export type TimeOfDay = (typeof timesOfDay)[number];
/** What a medicine is taken as. It gives the unit of its intakes and of its stock: tablets, millilitres, puffs… */
export const forms = ["tablet", "capsule", "sachet", "syrup", "drops", "inhaler", "injection", "patch", "cream", "suppository", "other"] as const;
export type Form = (typeof forms)[number];
/** Whether a medicine of this form goes in the weekly pillbox, until the person says otherwise. */
export const goesInPillbox = (form: Form) => form === "tablet" || form === "capsule" || form === "sachet";

/**
 * The form the reference lists write in full, in French, German or Italian (`comprimé pelliculé`,
 * `Injektionslösung`, `capsula rigida`): a tablet when it tells nothing, `other` when it tells
 * something that is none of the forms. The first match wins:
 * a tablet to dissolve is still a tablet, a powder in a capsule to inhale is inhaled.
 */
export function formIn(text: string | null | undefined): Form {
  const found: [RegExp, Form][] = [
    [/^(?!ga[sz]).*(comprimé|tablet|compressa)/, "tablet"],
    [/suppos|zäpfchen/, "suppository"],
    [/inhal|inalaz|aérosol|aerosol|nébulis|nebuli|vernebl/, "inhaler"],
    [/injec|injek|iniett|seringue|siringa|spritze|stylo|perfusion|infusion|parentéral|parenteral/, "injection"],
    [/patch|transderm|pflaster|emplâtre|cerotto/, "patch"],
    [/goutte|drop|tropfen|druppel|gocce|collyre|collirio/, "drops"],
    [/crème|creme|cream|crema|pommade|gel\b|salbe|onguent|unguento|cutané|cutanea|auf der haut/, "cream"],
    // After the drops and the ointments for the nose: what is left is a spray, counted in puffs.
    [/nasal|nasen/, "inhaler"],
    [/sirop|syrup|sirup|siroop|sciroppo|buvable|oral solution|soluzione orale|suspension|sospensione|(lösung|flüssigkeit) zum einnehmen/, "syrup"],
    [/gélule|gelule|capsul|kapsel/, "capsule"],
    // Swallowed whole or left to melt, one at a time, and named without the word tablet.
    [/dragée|lyophilisat|liofilizzato|film orod/, "tablet"],
    // Homeopathic pellets, counted by the pellet and sold by weight; `granulés` are a sachet to dissolve.
    [/granules\b|granuli\b|globuli|streuk/, "other"],
    [/sachet|poudre|granul|beutel|pulver|polvere|bustin/, "sachet"],
  ];
  const lower = text?.trim().toLowerCase();
  if (!lower) return "tablet";
  return found.find(([pattern]) => pattern.test(lower))?.[1] ?? "other";
}
export type IntakeSchedule = Schedule & { timeOfDay: TimeOfDay };
export type Medicine = {
  id: string; name: string; form: Form; inPillbox: boolean; doseMg: number | null; boxCapacity: number; stockAlertThreshold: number;
  fmdCode: string | null; stock: number; schedules: IntakeSchedule[];
};

/** The most the API accepts for one medicine. */
export const maxSchedules = 20;

/** A number as the person would type it. */
export const typed = (value: number, language: string) => String(value).replace(".", (1.5).toLocaleString(language).charAt(1));

const decimals = (value: number, count: number) => Math.abs(value * 10 ** count - Math.round(value * 10 ** count)) < 1e-6;
const count = (value: number) => Number.isInteger(value) && value >= 0 && value <= 10_000;

/** An empty field is `empty`; undefined when what is typed is not acceptable. */
function numberIn<E>(text: string, empty: E, accepts: (value: number) => boolean): number | E | undefined {
  if (!text.trim()) return empty;
  const value = Number(text.trim().replace(",", "."));
  return Number.isFinite(value) && accepts(value) ? value : undefined;
}
/** Strength of a tablet: undefined when it is not one. */
export const readDose = (text: string) => numberIn(text, null, (v) => v > 0 && v <= 100_000 && decimals(v, 3));

/** `500 mg` or `1 g` in the reference list; anything else is left for the person to fill in. */
export function doseIn(text: string | null) {
  const match = /^(\d+(?:[.,]\d+)?)\s*(mg|g|µg|mcg)$/i.exec(text?.trim() ?? "");
  if (!match) return "";
  const factor = { mg: 1, g: 1000 }[match[2].toLowerCase()] ?? 0.001;
  return String(Number((Number(match[1].replace(",", ".")) * factor).toFixed(3)));
}

export type MedicineDraft = { name: string; form: Form; inPillbox: boolean; dose: string; box: string; stock: string; threshold: string; fmdCode: string | null; schedules: IntakeSchedule[] };

export const draftOf = (medicine: Medicine, language: string): MedicineDraft => ({
  name: medicine.name,
  form: medicine.form,
  inPillbox: medicine.inPillbox,
  dose: medicine.doseMg === null ? "" : typed(medicine.doseMg, language),
  box: medicine.boxCapacity ? String(medicine.boxCapacity) : "",
  stock: typed(medicine.stock, language),
  threshold: medicine.stockAlertThreshold ? String(medicine.stockAlertThreshold) : "",
  fmdCode: medicine.fmdCode,
  schedules: medicine.schedules,
});
export const newDraft = ({ form = "tablet", box = "", ...found }: { name: string; dose: string; fmdCode: string | null; form?: Form; box?: string }): MedicineDraft =>
  ({ box, stock: "", threshold: "", schedules: [], form, inPillbox: goesInPillbox(form), ...found });
/** Choosing another form also answers the pillbox question, as it would for a new medicine. */
export const withForm = <D extends { form: Form; inPillbox: boolean }>(draft: D, form: Form): D => ({ ...draft, form, inPillbox: goesInPillbox(form) });

/** How many a box holds, in the unit of its form: `30`, `84 (3 x 28)`, `150 ml` of a syrup. Empty when the list does not say it plainly. */
export function boxIn(packaging: string | null | undefined, form: Form) {
  const match = /^(\d{1,5})(\s*ml)?(\s*\(.*\))?$/i.exec(packaging?.trim() ?? "");
  if (!match) return "";
  return (match[2] ? form === "syrup" : goesInPillbox(form) || form === "suppository") ? match[1] : "";
}

/** What the reference list knows of a medicine: every field of the form it can fill. */
export type Known = { name: string; dose: string; fmdCode: string | null; form: Form; box: string };
export function knownOf(item: { name: string | null; dose: string | null; fmdCode: string | null; packaging?: string | null; pharmaceuticalForm?: string | null }, typed = ""): Known {
  const form = formIn(item.pharmaceuticalForm);
  return { name: item.name ?? typed, dose: doseIn(item.dose), fmdCode: item.fmdCode, form, box: boxIn(item.packaging, form) };
}
/** A medicine picked for a draft already begun: what the list knows replaces, what it does not know stays. */
export const withKnown = (draft: MedicineDraft, known: Known): MedicineDraft =>
  ({ ...withForm(draft, known.form), name: known.name, fmdCode: known.fmdCode, ...(known.dose && { dose: known.dose }), ...(known.box && { box: known.box }) });

/** Reads what was typed: a field is undefined while it is not valid, and `values` null while any is. */
export function readDraft(draft: MedicineDraft, medicine: Medicine | null, language: string) {
  const name = draft.name.trim();
  const dose = readDose(draft.dose);
  const box = numberIn(draft.box, 0, count);
  const threshold = numberIn(draft.threshold, 0, count);
  // A stock can be negative when intakes were counted without a refill: only a change is checked.
  const changed = !medicine || draft.stock !== typed(medicine.stock, language);
  const stock = changed ? numberIn(draft.stock, 0, (v) => v >= 0 && v <= 9999 && decimals(v, 2)) : medicine.stock;
  const valid = !!name && dose !== undefined && box !== undefined && threshold !== undefined && stock !== undefined;
  return {
    dose, box, threshold, stock,
    /** To send as a difference, after the rest: it must not be added twice if the rest has to be tried again. */
    stockDelta: medicine && stock !== undefined ? Math.round((stock - medicine.stock) * 100) / 100 : 0,
    values: valid ? {
      name, form: draft.form, inPillbox: draft.inPillbox, doseMg: dose, boxCapacity: box, stockAlertThreshold: threshold, fmdCode: draft.fmdCode,
      schedules: draft.schedules.map(({ timeOfDay, intervalDays, tabletCount, startDate, endDate }) => ({ timeOfDay, intervalDays, tabletCount, startDate, endDate })),
    } : null,
  };
}

/** The official leaflet of this box, in the language closest to the person's. */
export function leafletUrl(items: { fmdCode: string | null; leafletUrlFr: string | null; leafletUrlDe: string | null; leafletUrlNl: string | null }[] | undefined, code: string | null, language: string) {
  const found = code ? items?.find((item) => item.fmdCode === code) : undefined;
  const url = (found && (language === "de" ? found.leafletUrlDe ?? found.leafletUrlFr : found.leafletUrlFr ?? found.leafletUrlDe)) || found?.leafletUrlNl;
  return url && /^https?:\/\//.test(url) ? url : null;
}

/** Moments with their sentence, those taken alike together: `Matin et soir`, `1`. */
export function intakesByMoment(schedules: IntakeSchedule[], format: Pick<ReturnType<typeof createFormat>, "intakes">, form: Form = "tablet") {
  const lines = new Map<string, TimeOfDay[]>();
  for (const time of timesOfDay) {
    const own = schedules.filter((s) => s.timeOfDay === time);
    if (own.length === 0) continue;
    const text = format.intakes(own, form);
    lines.set(text, [...(lines.get(text) ?? []), time]);
  }
  return [...lines].map(([text, times]) => ({ text, times }));
}

/** How long a treatment lasts: without end, until a day, or for a number of days. */
export type Duration = { kind: "none" } | { kind: "until"; day: Day } | { kind: "days"; days: string };

/** Last day of the treatment; undefined while the number of days is not valid. */
export function endOf(duration: Duration, first: Day): Day | null | undefined {
  if (duration.kind === "none") return null;
  if (duration.kind === "until") return duration.day < first ? undefined : duration.day;
  const days = Number(duration.days);
  return Number.isInteger(days) && days >= 1 && days <= 3650 ? addDays(first, days - 1) : undefined;
}

/** The other way of saying the same end, when there is one. */
export function durationAs(kind: Duration["kind"], current: Duration, first: Day): Duration {
  const end = endOf(current, first);
  if (kind === "none") return { kind };
  if (kind === "until") return { kind, day: end ?? addDays(first, 6) };
  return { kind, days: String(end ? daysBetween(first, end) + 1 : 7) };
}

/** An intake as typed: it may not be valid yet. */
export type IntakeLine = { key: number; timeOfDay: TimeOfDay; tablets: string; interval: string; startDate: Day | null; duration: Duration };

let lastKey = 0;
export const toLine = (s: IntakeSchedule, tablets: (count: number) => string): IntakeLine => ({
  key: ++lastKey, timeOfDay: s.timeOfDay, tablets: tablets(s.tabletCount), interval: String(s.intervalDays), startDate: s.startDate,
  duration: s.endDate ? { kind: "until", day: s.endDate } : { kind: "none" },
});
export const intervalOf = (line: IntakeLine) => { const n = Number(line.interval); return Number.isInteger(n) && n >= 1 && n <= 365 ? n : null; };
/** An interval is counted from a first day; without one, today. */
export const firstOf = (line: IntakeLine) => line.startDate ?? today();

export function readLine(line: IntakeLine): IntakeSchedule | null {
  const tabletCount = parseTablets(line.tablets);
  const intervalDays = intervalOf(line);
  const endDate = endOf(line.duration, firstOf(line));
  if (tabletCount === null || intervalDays === null || endDate === undefined) return null;
  return { timeOfDay: line.timeOfDay, tabletCount, intervalDays, startDate: intervalDays > 1 ? firstOf(line) : line.startDate, endDate };
}

export const intakeModes = ["daily", "alternating", "weekdays", "every"] as const;
/** Cycle of an alternation: beyond a week it is easier to set line by line. */
export const maxCycle = 7;
/** Answers to the questions asked, in everyday words, to add an intake. */
export type IntakeAnswers = {
  moment: TimeOfDay; mode: (typeof intakeModes)[number];
  /** Tablets each time: `daily` and `every`. */
  count: number;
  /** Tablets of each turn, from today: `alternating`. */
  cycle: number[];
  /** Tablets from Monday to Sunday: `weekdays`. */
  byDay: number[];
  interval: number; first: Day; duration: Duration;
};
/** What one press adds to a quantity: tablets are cut in halves, a syrup is measured by half spoons, the rest is counted whole. */
export const stepOf = (form: Form) => (form === "tablet" ? 0.5 : form === "syrup" ? 2.5 : 1);
/** The quantity a new intake starts from: one tablet, one 5 ml spoon, one of anything else. */
export const usualCount = (form: Form) => (form === "syrup" ? 5 : 1);
export const firstAnswers = (form: Form = "tablet"): IntakeAnswers => ({
  moment: "morning", mode: "daily", count: usualCount(form), cycle: form === "tablet" ? [1, 0.5] : [usualCount(form), usualCount(form) + stepOf(form)], byDay: Array<number>(7).fill(0), interval: 2, first: today(), duration: { kind: "none" },
});

export function schedulesFrom({ moment, mode, count, cycle, byDay, interval, first, duration }: IntakeAnswers) {
  const now = today(), week = weekDays(now);
  const start = mode === "every" ? first : now;
  const end = endOf(duration, start);
  const at = (tabletCount: number, intervalDays: number, startDate: Day | null): IntakeSchedule => ({ timeOfDay: moment, tabletCount, intervalDays, startDate, endDate: end ?? null });
  const all = {
    daily: () => [at(count, 1, null)],
    alternating: () => cycle.map((tablets, i) => at(tablets, cycle.length, addDays(now, i))),
    // From the next such day: today counts.
    weekdays: () => byDay.map((tablets, i) => at(tablets, 7, week[i] < now ? addDays(week[i], 7) : week[i])),
    every: () => [at(count, interval, first)],
  }[mode]();
  return {
    start,
    ended: end !== undefined,
    // Nothing that day, or a treatment over before its turn comes.
    schedules: all.filter((s) => s.tabletCount > 0 && !(s.startDate && s.endDate && s.startDate > s.endDate)),
  };
}
