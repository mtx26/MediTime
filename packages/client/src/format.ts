import { addDays, type Day, type Schedule, today } from "./days";
import { intakeLines, intakeText, type IntakeWords } from "./intakes";
import type { Form, TimeOfDay } from "./medicine";

const date = (day: Day) => new Date(`${day}T00:00:00Z`);

export type Translate = (key: string, values?: Record<string, unknown>) => string;


/** Dates, quantities and the short sentences made of them, in one language. */
export type Format = ReturnType<typeof createFormat>;
export function createFormat(t: Translate, language: string) {
  const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(language, { timeZone: "UTC", ...options });
  // French says "1er janvier", which Intl does not.
  const first = (text: string) => (language === "fr" ? text.replace(/(^|\s)1(?=\s|$)/, "$11er") : text);
  const dayMonth = format({ day: "numeric", month: "long" });
  const day = (d: Day) => first(dayMonth.format(date(d)));
  const upperFirst = (text: string) => text.charAt(0).toLocaleUpperCase(language) + text.slice(1);
  const number = (value: number) => new Intl.NumberFormat(language, { maximumFractionDigits: 6 }).format(value);
  /** `1½` tablets: halves, thirds and quarters are how they are spoken of and cut. */
  const tablets = (count: number) => {
    const whole = Math.floor(count);
    const fraction = { 0.25: "¼", 0.33: "⅓", 0.5: "½", 0.67: "⅔", 0.75: "¾" }[Math.round((count - whole) * 100) / 100];
    return fraction ? `${whole || ""}${fraction}` : number(count);
  };
  /** `2 gélules`, `5 ml`, `1½ comprimé`: a quantity with the unit of its form. */
  const quantity = (count: number, form: Form) => t(`units.${form}`, { count: Math.ceil(count), amount: count === 0 ? "0" : tablets(count) });
  /** Tablets are counted without their name, as they always were; the other forms say theirs. */
  const amount = (count: number, form: Form = "tablet") => (form === "tablet" ? tablets(count) : quantity(count, form));
  /** `4 janv.`, with the year when it could be mistaken for another one. */
  const shortDay = (d: Day) => first(format({ day: "numeric", month: "short", year: d > addDays(today(), 300) || d < addDays(today(), -300) ? "numeric" : undefined }).format(date(d)));
  const longWeekday = (d: Day) => format({ weekday: "long" }).format(date(d));
  const list = (items: string[]) => new Intl.ListFormat(language).format(items);
  /** `21–27 décembre`. The JavaScript engine of phones has no `formatRange`. */
  const weekRange = (from: Day, to: Day) =>
    typeof dayMonth.formatRange === "function" ? dayMonth.formatRange(date(from), date(to)) : `${day(from)} – ${day(to)}`;
  /** `Matin et soir`. German writes nouns with a capital anywhere in the sentence. */
  const moments = (times: TimeOfDay[]) => list(times.map((time, i) => (i > 0 && language !== "de" ? t(time).toLocaleLowerCase(language) : t(time))));
  const dose = (doseMg: number | null) => (doseMg === null ? "" : `${number(doseMg)} mg`);
  /** `Paracétamol 500 mg` */
  const medicine = (m: { name: string; doseMg: number | null }) => [m.name, dose(m.doseMg)].filter(Boolean).join(" ");
  /**
   * What to say of a stock that does not cover today: empty only when nothing is left. Some
   * tablets may remain, too few for the pillbox still to fill.
   */
  const shortage = (stock: number, form: Form = "tablet") => (stock > 0 ? t("medicine_list.left", { tablets: amount(stock, form) }) : t("medicine_list.empty_stock"));
  const words = (form: Form): IntakeWords => ({ t, day: shortDay, weekday: longWeekday, tablets: (count) => amount(count, form), list });
  return {
    shortDay,
    longWeekday: (d: Day) => upperFirst(longWeekday(d)),
    list,
    moments,
    /** `1er`, `2e`: only French needs more than the number. */
    nth: (n: number) => (language === "fr" ? (n === 1 ? "1er" : `${n}e`) : String(n)),
    number,
    tablets,
    quantity,
    amount,
    /** `Millilitres`: what a quantity of this form is counted in, as the name of a field. */
    unit: (form: Form) => t(`units.${form}_label`),
    /** `1 puis ½, en alternance` */
    intakes: (schedules: Schedule[], form: Form = "tablet") => intakeText(schedules, today(), words(form)),
    /** Same, for paper: one line for each schedule, with complete dates. */
    intakeLines: (schedules: Schedule[], form: Form = "tablet") => intakeLines(schedules, today(), { ...words(form), day: (d) => first(format({ day: "numeric", month: "short", year: "numeric" }).format(date(d))) }),
    weekday: (d: Day) => format({ weekday: "short" }).format(date(d)),
    /** `J` */
    weekdayLetter: (d: Day) => format({ weekday: "narrow" }).format(date(d)),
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
    weekRange,
    /** Each language uses what it needs: `from` and `to`, or `range` ready made. */
    week: (from: Day, to: Day) => t("calendar_week.week_of", {
      from: from.slice(0, 7) === to.slice(0, 7) ? first(String(Number(from.slice(8)))) : day(from),
      to: day(to),
      range: weekRange(from, to),
    }),
    dose,
    medicine,
    /** What to buy again, as a message for whoever goes to the pharmacy. */
    shoppingMessage: (calendarName: string, medicines: { name: string; doseMg: number | null; stock: number; form?: Form }[]) => [
      t("shopping.message", { name: calendarName }),
      ...medicines.map((m) => `• ${t(m.stock < 0 ? "shopping.line_missing" : "shopping.line_left", { medicine: medicine(m), tablets: m.stock === 0 ? 0 : amount(Math.abs(m.stock), m.form) })}`),
    ].join("\n"),
    /** Medicines to buy again, in one line: the medicine and its date, or how many there are. */
    lowStock: (low: { name: string; until: Day; stock: number; form?: Form }[]) => {
      if (low.length > 1) return t("stock_alert_line.several", { count: low.length });
      const [{ name, until, stock, form }] = low;
      if (until >= today()) return t("stock_alert_line.until", { name, date: day(until) });
      return stock > 0 ? t("stock_alert_line.left", { name, tablets: amount(stock, form) }) : t("stock_alert_line.empty", { name });
    },
    shortage,
    /** `4 prises aujourd'hui, dont 2 ce matin`: the total, then the first moment of the day. */
    dayCount: (times: TimeOfDay[]) => {
      if (times.length === 0) return t("calendar_list.today_none");
      const first = times.filter((time) => time === times[0]).length;
      const when = t(`calendar_list.when_${times[0]}`);
      return first === times.length
        ? t("calendar_list.today_at_once", { count: times.length, when })
        : t("calendar_list.today_including", { count: times.length, first, when });
    },
  };
}
