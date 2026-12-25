import type { Texts } from "../texts.js";
import { addDays, type Schedule, tabletsDue, weekStart } from "./schedule.js";

export type Forecast = { date: string; stock: number };

/**
 * Days on which a medicine should be bought again over the coming year: each time the
 * projected stock reaches the alert threshold, a box is assumed to be bought.
 * In pillbox mode the stock leaves a week at a time, so the reminder falls on the Monday
 * of the pillbox that crosses the threshold, or today when that Monday is past.
 */
export function reorderDates(
  medicine: { stock: number; stockAlertThreshold: number; boxCapacity: number; schedules: Schedule[] },
  from: string,
  mode: "daily" | "pillbox",
  { horizonDays = 365, prepared = false }: { horizonDays?: number; /** This week's pillbox already took its tablets. */ prepared?: boolean } = {},
): Forecast[] {
  const step = mode === "pillbox" ? 7 : 1;
  const start = mode === "daily" ? from : addDays(weekStart(from), prepared ? 7 : 0);
  const dates: Forecast[] = [];
  let stock = medicine.stock;
  // A treatment that ends soon enough: once the stock covers the rest, nothing is to be bought.
  const ends = medicine.schedules.every((s) => s.endDate && s.endDate < addDays(start, horizonDays));
  let left = tabletsDue(medicine.schedules, start, horizonDays);
  /** Records a purchase if one is needed on `day`; false when nothing more can be projected. */
  const check = (day: string) => {
    if (stock > medicine.stockAlertThreshold || (ends && Math.max(stock, 0) >= left - 0.001)) return true;
    dates.push({ date: day < from ? from : day, stock });
    // Without a known box size the next purchase cannot be projected.
    if (medicine.boxCapacity <= 0) return false;
    stock += medicine.boxCapacity;
    // A box smaller than what one step consumes would alert forever on the same day.
    return stock > medicine.stockAlertThreshold;
  };
  if (prepared && !check(from)) return dates;
  for (let offset = 0; offset < horizonDays; offset += step) {
    const day = addDays(start, offset);
    const due = tabletsDue(medicine.schedules, day, step);
    stock = Math.round((stock - due) * 100) / 100;
    left -= due;
    if (!check(day)) break;
  }
  return dates;
}

// Every line-break form becomes an escaped one and other control characters are dropped:
// a raw CR or LF in a name would let it add properties or events to the feed.
const escapeText = (text: string) =>
  text.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r\n|\r|\n/g, "\\n").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "");
const compact = (day: string) => day.replaceAll("-", "");

/** iCalendar feed of the reorder reminders of a calendar (RFC 5545, all-day events). */
export function reorderFeed(
  calendar: { id: string; name: string },
  medicines: { id: string; name: string; form: string; doseMg: number | null; stockAlertThreshold: number; boxCapacity: number; forecast: Forecast[] }[],
  now: Date,
  text: Texts,
  amount: (count: number, form: string) => string = String,
): string {
  const stamp = `${now.toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`;
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MediTime//Stock//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(calendar.name)}`, "X-PUBLISHED-TTL:PT6H", "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
  ];
  for (const medicine of medicines) {
    const dose = medicine.doseMg ? ` (${medicine.doseMg} mg)` : "";
    for (const { date, stock } of medicine.forecast) {
      lines.push(
        "BEGIN:VEVENT", `UID:${medicine.id}-${compact(date)}@meditime`, `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${compact(date)}`, `DTEND;VALUE=DATE:${compact(addDays(date, 1))}`,
        `SUMMARY:${escapeText(`💊 ${text("agenda_event", { medicine: `${medicine.name}${dose}` })}`)}`,
        `DESCRIPTION:${escapeText(text("agenda_detail", { calendar: calendar.name, stock: amount(stock, medicine.form) }))}`,
        "TRANSP:TRANSPARENT", "END:VEVENT",
      );
    }
  }
  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}
