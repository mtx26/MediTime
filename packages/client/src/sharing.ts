import { addDays, type Day, today } from "./days";

/** What someone may do in a calendar, the least first. The owner is apart. */
export const roles = ["viewer", "editor", "admin"] as const;
export type Role = (typeof roles)[number];

/** How long a link works: always, for some days, or until a day. */
export type LinkEnd = "always" | "7" | "30" | "date";
export const linkDays = [7, 30] as const;

/** A link ends at midnight where the person is: the day before is its last one. */
export const lastDayOf = (expiresAt: string): Day => today(new Date(new Date(expiresAt).getTime() - 1));
export const expiryOf = (day: Day) => new Date(`${addDays(day, 1)}T00:00:00`).toISOString();

/** The choice that a link stands for today. */
export function linkEndOf(expiresAt: string | null, now = today()): LinkEnd {
  if (!expiresAt) return "always";
  const days = linkDays.find((count) => addDays(now, count) === lastDayOf(expiresAt));
  return days ? (String(days) as LinkEnd) : "date";
}

export const sharedCalendarUrl = (site: string, language: string, token: string) => `${site}/${language}/shared-token-calendar/${token}`;

/** The address an agenda reads by itself, and the pages where each service adds it. */
export function agendaUrls(api: string, language: string, token: string, calendarName: string) {
  const feed = `${api}/api/public/ics/${language}/${token}.ics`;
  const subscribe = feed.replace(/^https?:/, "webcal:");
  return {
    feed,
    apple: subscribe,
    google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(subscribe)}`,
    outlook: `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(feed)}&name=${encodeURIComponent(calendarName)}`,
  };
}
