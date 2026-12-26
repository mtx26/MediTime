import { addDays, daysBetween, type Day, isDue, type Schedule } from "./days";

/** Tablets are counted in hundredths, as stored: adding decimals would drift. */
const taken = (schedules: Schedule[], day: Day) =>
  schedules.reduce((sum, s) => sum + (isDue(s, day) ? Math.round(s.tabletCount * 100) : 0), 0);
export const tabletsOn = (schedules: Schedule[], day: Day) => taken(schedules, day) / 100;

/** Reads what people type for a number of tablets: `1`, `0,5`, `½`, `1 ½`, `1/3`, `1 1/3`. Kept to the hundredth, as the server does. */
export function parseTablets(text: string): number | null {
  const match = /^(\d*)([.,]\d{1,2})?\s*(?:([¼½¾⅓⅔])|(\d{1,2})\s*\/\s*(\d{1,2}))?$/.exec(text.trim());
  if (!match || match[0] === "") return null;
  const [, whole, decimal, sign, over, under] = match;
  const part = sign ? { "¼": 25, "½": 50, "¾": 75, "⅓": 33, "⅔": 67 }[sign]! : under ? (Number(under) ? Math.round((Number(over) / Number(under)) * 100) : NaN) : 0;
  // `1,5½` means nothing; `3 1/2` needs its space, or it would read as 31 halves.
  if ((decimal && part) || (under && whole && !/\d\s+\d/.test(text))) return null;
  const hundredths = Math.round(Number(`${whole || 0}${(decimal ?? "").replace(",", ".")}`) * 100) + part;
  return hundredths > 0 && hundredths <= 999_900 ? hundredths / 100 : null;
}

/** The next value a + or − button gives: back on the steps, wherever a typed value stood between them. */
export function stepFrom(value: number, step: number, up: boolean, min: number, max: number) {
  const at = value / step, next = (up ? Math.floor(at + 1e-6) + 1 : Math.ceil(at - 1e-6) - 1) * step;
  return Math.min(max, Math.max(min, Math.round(next * 100) / 100));
}

/** What is taken from `from` to `to`, repeating every `cycle.length` days. */
type Period = { from: Day; to: Day | null; cycle: number[] };

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const mod = (a: number, b: number) => ((a % b) + b) % b;
const same = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Between two dates where a schedule starts or ends, the treatment repeats. Null when its cycle exceeds a year. */
function periods(schedules: Schedule[], today: Day): Period[] | null {
  const bounds = new Set([today]);
  for (const s of schedules) {
    if (s.startDate && s.startDate > today) bounds.add(s.startDate);
    if (s.endDate && s.endDate >= today) bounds.add(addDays(s.endDate, 1));
  }
  const starts = [...bounds].sort();
  const found: Period[] = [];
  for (const [i, from] of starts.entries()) {
    const active = schedules.filter((s) => !(s.endDate && s.endDate < from) && !(s.startDate && s.startDate > from));
    const length = active.reduce((l, s) => { const n = s.startDate ? s.intervalDays : 1; return (l * n) / gcd(l, n); }, 1);
    if (length > 366) return null;
    const all = Array.from({ length }, (_, d) => taken(active, addDays(from, d)));
    let shortest = 1;
    while (length % shortest || !all.every((x, d) => x === all[d % shortest])) shortest++;
    const cycle = all.slice(0, shortest);
    const to = starts[i + 1] ? addDays(starts[i + 1], -1) : null;

    // A schedule starting tomorrow does not cut the sentence when the same cycle already fits today.
    const last = found.at(-1);
    if (last) {
      const gap = daysBetween(last.from, from);
      const earlier = cycle.map((_, d) => cycle[mod(d - gap, shortest)]);
      if (gap < shortest && Array.from({ length: gap }).every((_, d) => earlier[d] === last.cycle[d % last.cycle.length])) {
        found[found.length - 1] = { ...last, to, cycle: earlier };
        continue;
      }
      if (last.cycle.length === shortest && same(cycle, cycle.map((_, d) => last.cycle[(gap + d) % shortest]))) {
        last.to = to;
        continue;
      }
    }
    found.push({ from, to, cycle });
  }
  return found;
}

/** Starts the cycle on its first day with something to take. A week keeps its days. */
function aligned({ from, to, cycle }: Period): Period {
  const first = cycle.length === 7 ? 0 : Math.max(0, cycle.findIndex((x) => x > 0));
  return { from: addDays(from, first), to, cycle: [...cycle.slice(first), ...cycle.slice(0, first)] };
}

/** What the sentence needs from the application: its translations and its formats. */
export type IntakeWords = {
  t: (key: string, values?: Record<string, string | number>) => string;
  /** Short date: `4 janv.`, with the year when it is far. */
  day: (day: Day) => string;
  /** Name of the day of the week: `jeudi`. */
  weekday: (day: Day) => string;
  /** `1½` */
  tablets: (count: number) => string;
  /** `lundi, mercredi et vendredi` */
  list: (items: string[]) => string;
};

/** A longer sentence takes more than two lines in a list; the detail is one tap away. */
const longest = 60;

/**
 * One moment of the day in one short sentence: what is taken now and the next change.
 * Texts are not glued condition by condition: conditions are added up day by day, and what
 * repeats is then put into words. Two treatments that differ never read the same; when no
 * simple wording is exact, the sentence only speaks of today and says that it varies.
 */
export const intakeText = (schedules: Schedule[], today: Day, words: IntakeWords) => intakeSentence(schedules, today, words).text;

/** `exactDays`: how many days, from today, the sentence describes exactly. Null when it says it all. */
export function intakeSentence(schedules: Schedule[], today: Day, words: IntakeWords): { text: string; exactDays: number | null } {
  const { t } = words;
  const count = (hundredths: number) => (hundredths ? words.tablets(hundredths / 100) : t("intakes.nothing"));
  const complete = (text: string) => ({ text, exactDays: null });
  if (schedules.length === 0) return complete(t("intakes.none"));
  const current = schedules.filter((s) => !s.endDate || s.endDate >= today);
  if (current.length === 0) return complete(t("intakes.ended", { date: words.day(schedules.map((s) => s.endDate!).sort().at(-1)!) }));
  const varies = { text: t("intakes.varies", { tablets: count(taken(current, today)) }), exactDays: 1 };

  const week = (from: Day, cycle: number[]) => {
    const groups = new Map<number, Day[]>();
    // From Monday: the order in which people say the days.
    const monday = mod(1 - new Date(`${from}T00:00:00Z`).getUTCDay(), 7);
    for (let d = 0; d < 7; d++) {
      const i = (monday + d) % 7;
      groups.set(cycle[i], [...(groups.get(cycle[i]) ?? []), addDays(from, i)]);
    }
    const say = ([tablets, days]: [number, Day[]]) => t("intakes.weekly", { tablets: count(tablets), days: words.list(days.map(words.weekday)) });
    const doses = [...groups];
    const usual = doses.find(([tablets, days]) => tablets > 0 && days.length >= 4);
    if (!usual) return words.list(doses.filter(([tablets]) => tablets > 0).map(say));
    return t("intakes.except", { tablets: count(usual[0]), others: words.list(doses.filter((dose) => dose !== usual).map(say)) });
  };
  const rhythm = ({ from, cycle }: Period): string | null => {
    if (cycle.every((x) => x === 0)) return t("intakes.nothing");
    if (cycle.length === 1) return count(cycle[0]);
    if (cycle.length === 7) return week(from, cycle);
    if (cycle.filter((x) => x > 0).length === 1) return t("intakes.every", { tablets: count(cycle.find((x) => x > 0)!), days: cycle.length });
    if (cycle.length === 2) return t("intakes.alternating", { first: count(cycle[0]), second: count(cycle[1]) });
    if (cycle.length <= 6) return t("intakes.loop", { first: cycle.slice(0, -1).map(count).join(", "), last: count(cycle.at(-1)!) });
    return null;
  };
  const starting = (text: string, from: Day) =>
    from === addDays(today, 1) ? t("intakes.from_tomorrow", { text }) : t("intakes.from", { text, date: words.day(from) });

  const sentence = () => {
    const all = periods(current, today);
    if (!all) return varies;
    const idle = ({ cycle }: Period) => cycle.every((x) => x === 0);
    while (all.length && idle(all.at(-1)!)) all.pop();
    while (all.length && idle(all[0])) all.shift();
    if (all.length === 0) return varies;
    const { from, to, cycle } = aligned(all[0]);
    const [next, ...later] = all.slice(1);
    if (to && from > to) return varies;
    if (to && !next && cycle.length !== 7 && daysBetween(from, to) < cycle.length) {
      const days = Array.from({ length: daysBetween(from, to) + 1 }, (_, d) => cycle[d % cycle.length]).filter((x) => x > 0);
      const tablets = count(cycle[0]);
      if (days.length === 1) {
        if (from === today) return complete(t("intakes.only_today", { tablets }));
        if (from === addDays(today, 1)) return complete(t("intakes.only_tomorrow", { tablets }));
        return complete(t("intakes.only", { tablets, date: words.day(from) }));
      }
    }
    let text = rhythm({ from, to, cycle });
    if (text === null) return varies;
    if (from > today) text = starting(text, from);
    else if (cycle.length > 3 && cycle.length !== 7) text = t("intakes.from_today", { text });
    if (!next) return complete(to ? t("intakes.until", { text, date: words.day(to) }) : text);

    const then = aligned(next);
    const nextText = then.from === next.from ? rhythm(then) : null;
    if (nextText === null) return { text: t("intakes.changes", { text, date: words.day(next.from) }), exactDays: daysBetween(today, next.from) };
    text = t("intakes.then", { text, next: starting(nextText, then.from) });
    if (later.length) return { text: `${text} …`, exactDays: daysBetween(today, later[0].from) };
    return complete(next.to ? t("intakes.until", { text, date: words.day(next.to) }) : text);
  };
  const found = sentence();
  return found.text.length <= longest ? found : varies;
}

/**
 * The same intakes for paper, where the sheet is read on another day than it was made: every
 * schedule on its own line, adding up, with its next date and never "tomorrow" or "varies".
 * What is over is left out.
 */
export function intakeLines(schedules: Schedule[], today: Day, words: IntakeWords): string[] {
  const { t } = words;
  return schedules.flatMap(({ tabletCount, startDate, endDate, ...schedule }) => {
    const interval = startDate ? schedule.intervalDays : 1;
    const late = startDate ? Math.max(0, daysBetween(startDate, today)) : 0;
    const next = startDate ? addDays(startDate, Math.ceil(late / interval) * interval) : today;
    if (endDate && endDate < next) return [];
    const tablets = words.tablets(tabletCount);
    if (endDate && daysBetween(next, endDate) < interval) return [t("intakes.only", { tablets, date: words.day(next) })];
    let text = tablets;
    if (interval === 7) text = t("intakes.weekly", { tablets, days: words.weekday(next) });
    else if (interval > 1) text = t("intakes.every", { tablets, days: interval });
    if (startDate && (startDate > today || (interval > 1 && interval !== 7))) text = t("intakes.from", { text, date: words.day(next) });
    return [endDate ? t("intakes.until", { text, date: words.day(endDate) }) : text];
  });
}
