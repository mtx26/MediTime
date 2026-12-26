import { readFileSync } from "node:fs";
import { createInstance } from "i18next";
import { describe, expect, it } from "vitest";
import { addDays, type Day, type Schedule } from "../src/days";
import { intakeLines, intakeSentence, type IntakeWords, intakeText, parseTablets, stepFrom, tabletsOn } from "../src/intakes";

const day0 = "2026-12-24"; // a Thursday
const languages = ["fr", "en", "de", "es", "it", "pt", "ru", "ja", "zh"];
const row = (tabletCount: number, intervalDays = 1, startDate: Day | null = null, endDate: Day | null = null): Schedule => ({ tabletCount, intervalDays, startDate, endDate });

function wordsIn(language: string): IntakeWords {
  const file = new URL(`../../i18n/src/locales/${language}/translation.json`, import.meta.url);
  const i18n = createInstance();
  void i18n.init({ lng: language, initAsync: false, interpolation: { escapeValue: false }, resources: { [language]: { translation: JSON.parse(readFileSync(file, "utf8")) as Record<string, string> } } });
  const format = (options: Intl.DateTimeFormatOptions) => {
    const intl = new Intl.DateTimeFormat(language, { timeZone: "UTC", ...options });
    return (day: Day) => intl.format(new Date(`${day}T00:00:00Z`));
  };
  const list = new Intl.ListFormat(language);
  return {
    t: (key, values) => i18n.t(key, values ?? {}),
    day: format({ day: "numeric", month: "short", year: "numeric" }),
    weekday: format({ weekday: "long" }),
    tablets: (count) => `${Math.floor(count) || ""}${{ 0.25: "¼", 0.5: "½", 0.75: "¾" }[count % 1] ?? ""}`,
    list: (items) => list.format(items),
  };
}

describe("intakeText", () => {
  const fr = wordsIn("fr");
  it.each<[string, Schedule[]]>([
    ["Aucune prise prévue", []],
    ["Terminé le 20 déc. 2026", [row(1, 1, null, "2026-12-20")]],
    ["1", [row(1)]],
    ["1½", [row(1), row(0.5)]],
    ["1 puis ½, en alternance", [row(1, 2, day0), row(0.5, 2, "2026-12-25")]],
    ["½ tous les 2 jours dès demain", [row(0.5, 2, "2026-12-23")]],
    ["1 le jeudi", [row(1, 7, day0)]],
    ["1, sauf 2 le jeudi", [row(1), row(1, 7, day0)]],
    ["1 le lundi, mercredi et vendredi et ½ le samedi", [row(1, 7, "2026-12-21"), row(1, 7, "2026-12-23"), row(1, 7, "2026-12-25"), row(0.5, 7, "2026-12-26")]],
    ["1 tous les 10 jours dès le 27 déc. 2026", [row(1, 10, "2026-12-27")]],
    ["1, jusqu'au 7 janv. 2027", [row(1, 1, null, "2027-01-07")]],
    ["1 le 30 déc. 2026 seulement", [row(1, 1, "2026-12-30", "2026-12-30")]],
    ["2, puis 1 dès le 29 déc. 2026 …", [row(2, 1, null, "2026-12-28"), row(1, 1, "2026-12-29", "2027-01-04"), row(0.5, 2, "2027-01-05", "2027-01-18")]],
  ])("%s", (text, schedules) => {
    expect(intakeText(schedules, day0, fr)).toBe(text);
  });

  // The same words for two different treatments could make someone take the wrong dose.
  it.each(languages)("never says the same for two different treatments (%s)", (language) => {
    const words = wordsIn(language);
    let seed = 1;
    const random = () => ((seed = (seed * 48271) % 2147483647) - 1) / 2147483646;
    const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)];
    const between = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
    const seen = new Map<string, { taken: number[]; schedules: Schedule[] }>();
    for (let n = 0; n < 4000; n++) {
      const schedules = Array.from({ length: pick([1, 1, 2, 2, 3]) }, () => {
        const interval = pick([1, 1, 2, 2, 3, 4, 7, 7, 14, 28, 5]);
        const start = interval > 1 || random() < 0.3 ? addDays(day0, between(-10, 12)) : null;
        const from = start && start > day0 ? start : day0;
        return row(pick([0.25, 0.5, 1, 1, 1.5, 2]), interval, start, random() < 0.35 ? addDays(from, between(0, 30)) : null);
      });
      const { text, exactDays } = intakeSentence(schedules, day0, words);
      expect(text).not.toMatch(/intakes\.|\{\{|undefined/);
      const taken = Array.from({ length: Math.min(exactDays ?? 90, 90) }, (_, d) => tabletsOn(schedules, addDays(day0, d)));
      const key = `${exactDays} ${text}`;
      const other = seen.get(key);
      if (!other) seen.set(key, { taken, schedules });
      else if (String(other.taken) !== String(taken)) expect({ text, schedules }).toEqual({ text, schedules: other.schedules });
    }
  });
});

it("reads the numbers of tablets people type", () => {
  expect(["1", " 0,5 ", "1.25", "½", "1½", "2 ¾", ".5"].map(parseTablets)).toEqual([1, 0.5, 1.25, 0.5, 1.5, 2.75, 0.5]);
  expect(["", "0", "-1", "abc", "1,555", "0,5½", "10000", "½½"].map(parseTablets)).toEqual(Array(8).fill(null));
  expect(["1/3", "2/3", " 1 / 4 ", "1 1/3", "⅓", "1⅔", "3/2"].map(parseTablets)).toEqual([0.33, 0.67, 0.25, 1.33, 0.33, 1.67, 1.5]);
  expect(["1/0", "0/3", "11/3", "1,5 1/3", "/3", "1/"].map(parseTablets)).toEqual(Array(6).fill(null));
  expect([stepFrom(0.33, 0.5, true, 0.5, 99), stepFrom(0.33, 0.5, false, 0.5, 99), stepFrom(1.33, 0.5, false, 0.5, 99), stepFrom(1, 0.5, true, 0.5, 99), stepFrom(99, 0.5, true, 0.5, 99), stepFrom(7, 2.5, true, 2.5, 99)]).toEqual([0.5, 0.5, 1, 1.5, 99, 7.5]);
});

describe("intakeLines", () => {
  const fr = wordsIn("fr");
  it.each<[string[], Schedule[]]>([
    [["1"], [row(1)]],
    [["1 tous les 2 jours dès le 24 déc. 2026", "½ tous les 2 jours dès le 25 déc. 2026"], [row(1, 2, "2026-12-20"), row(0.5, 2, "2026-12-23")]],
    [["1", "1 le jeudi"], [row(1), row(1, 7, "2026-12-17")]],
    [["1 dès le 25 déc. 2026, jusqu'au 7 janv. 2027"], [row(1, 1, "2026-12-25", "2027-01-07")]],
    [["1 le 26 déc. 2026 seulement"], [row(1, 5, "2026-12-21", "2026-12-28")]],
    [[], [row(1, 1, null, "2026-12-23"), row(1, 5, "2026-12-21", "2026-12-25")]],
  ])("%s", (lines, schedules) => {
    expect(intakeLines(schedules, day0, fr)).toEqual(lines);
  });
});
