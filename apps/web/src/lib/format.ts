import { addDays, type Day, intakeLines, type IntakeWords, intakeText, type Schedule, today } from "@meditime/client";
import { useTranslation } from "react-i18next";

const date = (day: Day) => new Date(`${day}T00:00:00Z`);

/** Dates and quantities in the language of the page. */
export function useFormat() {
  const { t, i18n } = useTranslation();
  const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(i18n.language, { timeZone: "UTC", ...options });
  // French says "1er janvier", which Intl does not.
  const first = (text: string) => (i18n.language === "fr" ? text.replace(/(^|\s)1(?=\s|$)/, "$11er") : text);
  const dayMonth = format({ day: "numeric", month: "long" });
  const day = (d: Day) => first(dayMonth.format(date(d)));
  const upperFirst = (text: string) => text.charAt(0).toLocaleUpperCase(i18n.language) + text.slice(1);
  const number = (value: number) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 6 }).format(value);
  /** `1½` tablets: halves are how they are spoken of and cut. */
  const tablets = (count: number) => {
    const whole = Math.floor(count);
    const fraction = { 0.25: "¼", 0.5: "½", 0.75: "¾" }[Math.round((count - whole) * 100) / 100];
    return fraction ? `${whole || ""}${fraction}` : number(count);
  };
  /** `4 janv.`, with the year when it could be mistaken for another one. */
  const shortDay = (d: Day) => first(format({ day: "numeric", month: "short", year: d > addDays(today(), 300) || d < addDays(today(), -300) ? "numeric" : undefined }).format(date(d)));
  const longWeekday = (d: Day) => format({ weekday: "long" }).format(date(d));
  const list = (items: string[]) => new Intl.ListFormat(i18n.language).format(items);
  const words: IntakeWords = { t: (key, values) => t(key, values ?? {}), day: shortDay, weekday: longWeekday, tablets, list };
  return {
    shortDay,
    longWeekday: (d: Day) => upperFirst(longWeekday(d)),
    list,
    number,
    tablets,
    /** `1 puis ½, en alternance` */
    intakes: (schedules: Schedule[]) => intakeText(schedules, today(), words),
    /** Same, for paper: one line for each schedule, with complete dates. */
    intakeLines: (schedules: Schedule[]) => intakeLines(schedules, today(), { ...words, day: (d) => first(format({ day: "numeric", month: "short", year: "numeric" }).format(date(d))) }),
    weekday: (d: Day) => format({ weekday: "short" }).format(date(d)),
    /** `24 décembre` */
    day,
    /** `24 décembre 2026` */
    longDate: (d: Day) => first(format({ day: "numeric", month: "long", year: "numeric" }).format(date(d))),
    /** `Jeudi 24 décembre` */
    fullDay: (d: Day) => upperFirst(first(format({ weekday: "long", day: "numeric", month: "long" }).format(date(d)))),
    month: (d: Day) => upperFirst(format({ month: "long", year: "numeric" }).format(date(d))),
    /** `janv.` */
    shortMonth: (d: Day) => format({ month: "short" }).format(date(d)),
    /** `24/12` */
    numericDay: (d: Day) => format({ day: "numeric", month: "numeric" }).format(date(d)),
    /** `21–27 décembre` */
    weekRange: (from: Day, to: Day) => dayMonth.formatRange(date(from), date(to)),
    /** Each language uses what it needs: `from` and `to`, or `range` ready made. */
    week: (from: Day, to: Day) => t("calendar_week.week_of", {
      from: from.slice(0, 7) === to.slice(0, 7) ? first(String(Number(from.slice(8)))) : day(from),
      to: day(to),
      range: dayMonth.formatRange(date(from), date(to)),
    }),
    dose: (doseMg: number | null) => (doseMg === null ? "" : `${number(doseMg)} mg`),
  };
}
