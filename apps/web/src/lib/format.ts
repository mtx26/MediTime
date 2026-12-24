import type { Day } from "@meditime/client";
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
  return {
    weekday: (d: Day) => format({ weekday: "short" }).format(date(d)),
    /** `24 décembre` */
    day,
    /** `Jeudi 24 décembre` */
    fullDay: (d: Day) => upperFirst(first(format({ weekday: "long", day: "numeric", month: "long" }).format(date(d)))),
    month: (d: Day) => upperFirst(format({ month: "long", year: "numeric" }).format(date(d))),
    /** Each language uses what it needs: `from` and `to`, or `range` ready made. */
    week: (from: Day, to: Day) => t("calendar_week.week_of", {
      from: from.slice(0, 7) === to.slice(0, 7) ? first(String(Number(from.slice(8)))) : day(from),
      to: day(to),
      range: dayMonth.formatRange(date(from), date(to)),
    }),
    /** `1½` tablets: halves are how they are spoken of and cut. */
    tablets: (count: number) => {
      const whole = Math.floor(count);
      const fraction = { 0.25: "¼", 0.5: "½", 0.75: "¾" }[Math.round((count - whole) * 100) / 100];
      if (!fraction) return new Intl.NumberFormat(i18n.language).format(count);
      return `${whole || ""}${fraction}`;
    },
    dose: (doseMg: number | null) => (doseMg === null ? "" : `${new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 6 }).format(doseMg)} mg`),
  };
}
