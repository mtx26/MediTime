import { expect, it } from "vitest";
import { agendaUrls, expiryOf, lastDayOf, linkEndOf, sharedCalendarUrl } from "../src";

it("keeps the last day a link works, whatever the hour", () => {
  for (const day of ["2026-12-31", "2027-03-28", "2026-10-25"]) expect(lastDayOf(expiryOf(day))).toBe(day);
});

it("finds the choice a link stands for", () => {
  const now = "2026-12-25";
  expect([null, expiryOf("2027-01-01"), expiryOf("2027-01-24"), expiryOf("2027-01-25"), expiryOf("2026-12-01")].map((end) => linkEndOf(end, now))).toEqual(["always", "7", "30", "date", "date"]);
});

it("writes the addresses to share", () => {
  expect(sharedCalendarUrl("https://site.example", "fr", "abc")).toBe("https://site.example/fr/shared-token-calendar/abc");
  const urls = agendaUrls("https://api.example", "fr", "abc", "Papi & Mamie");
  expect(urls.apple).toBe("webcal://api.example/api/public/ics/fr/abc.ics");
  expect(new URL(urls.google).searchParams.get("cid")).toBe(urls.apple);
  expect(new URL(urls.outlook).searchParams.get("url")).toBe(urls.feed);
  expect(new URL(urls.outlook).searchParams.get("name")).toBe("Papi & Mamie");
});
