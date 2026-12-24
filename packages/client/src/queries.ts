import { queryOptions } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import type { Api } from "./api";

/**
 * Cache keys form a tree, so that invalidating a node refreshes all that depends on it.
 * Everything computed from a calendar (schedule, stock, pillbox…) sits under its id.
 */
export const keys = {
  calendarLists: ["calendars"] as const,
  calendar: (calendarId: string) => ["calendar", calendarId] as const,
  invitations: ["invitations"] as const,
  notifications: ["notifications"] as const,
  settings: ["settings"] as const,
  devices: ["devices"] as const,
  catalog: ["catalog"] as const,
  share: (token: string) => ["share", token] as const,
};

/** Read side of the API: pass these to `useQuery`, `prefetchQuery`, `ensureQueryData`… */
export const createQueries = (api: Api) => {
  const calendar = api.calendars[":calendarId"];
  const trashed = (trash: boolean) => ({ trash: trash ? "true" : "false" }) as const;
  return {
    calendars: ({ trash = false } = {}) => queryOptions({
      queryKey: [...keys.calendarLists, { trash }],
      queryFn: () => parseResponse(api.calendars.$get({ query: trashed(trash) })),
    }),
    calendar: (calendarId: string) => queryOptions({
      queryKey: [...keys.calendar(calendarId), "details"],
      queryFn: () => parseResponse(calendar.$get({ param: { calendarId } })),
    }),
    medicines: (calendarId: string, { trash = false } = {}) => queryOptions({
      queryKey: [...keys.calendar(calendarId), "medicines", { trash }],
      queryFn: () => parseResponse(calendar.medicines.$get({ param: { calendarId }, query: trashed(trash) })),
    }),
    stockMovements: (calendarId: string, medicineId: string) => queryOptions({
      queryKey: [...keys.calendar(calendarId), "stock", medicineId],
      queryFn: () => parseResponse(calendar.medicines[":medicineId"].stock.$get({ param: { calendarId, medicineId } })),
    }),
    /** `week` is any day of the wanted week, as `YYYY-MM-DD`. */
    schedule: (calendarId: string, week: string) => queryOptions({
      queryKey: [...keys.calendar(calendarId), "schedule", week],
      queryFn: () => parseResponse(calendar.schedule.$get({ param: { calendarId }, query: { week } })),
    }),
    pillbox: (calendarId: string, week: string) => queryOptions({
      queryKey: [...keys.calendar(calendarId), "pillbox", week],
      queryFn: () => parseResponse(calendar.pillbox.$get({ param: { calendarId }, query: { week } })),
    }),
    pillboxHistory: (calendarId: string) => queryOptions({
      queryKey: [...keys.calendar(calendarId), "pillbox-history"],
      queryFn: () => parseResponse(calendar.pillbox.history.$get({ param: { calendarId } })),
    }),
    /** Intakes reported as not taken, between two days. */
    missedIntakes: (calendarId: string, from: string, to: string) => queryOptions({
      queryKey: [...keys.calendar(calendarId), "missed-intakes", from, to],
      queryFn: () => parseResponse(calendar["missed-intakes"].$get({ param: { calendarId }, query: { from, to } })),
    }),
    /** What reporting these intakes would give back; changes nothing. */
    missedIntakesPreview: (calendarId: string, json: { medicineId: string; from: string; to: string }) => queryOptions({
      queryKey: [...keys.calendar(calendarId), "missed-intakes-preview", json],
      queryFn: () => parseResponse(calendar["missed-intakes"].preview.$post({ param: { calendarId }, json })),
    }),
    members: (calendarId: string) => queryOptions({
      queryKey: [...keys.calendar(calendarId), "members"],
      queryFn: () => parseResponse(calendar.members.$get({ param: { calendarId } })),
    }),
    links: (calendarId: string) => queryOptions({
      queryKey: [...keys.calendar(calendarId), "links"],
      queryFn: () => parseResponse(calendar.links.$get({ param: { calendarId } })),
    }),
    /** Days to buy each medicine again, as the agenda feed shows them. */
    agenda: (calendarId: string) => queryOptions({
      queryKey: [...keys.calendar(calendarId), "agenda"],
      queryFn: () => parseResponse(calendar.links.feed.$get({ param: { calendarId } })),
    }),
    invitations: () => queryOptions({
      queryKey: keys.invitations,
      queryFn: () => parseResponse(api.invitations.$get()),
    }),
    notifications: () => queryOptions({
      queryKey: keys.notifications,
      queryFn: () => parseResponse(api.notifications.$get()),
    }),
    /** Phones that receive the reminders of this account. */
    devices: () => queryOptions({
      queryKey: keys.devices,
      queryFn: () => parseResponse(api.me.devices.$get()),
    }),
    settings: () => queryOptions({
      queryKey: keys.settings,
      queryFn: () => parseResponse(api.me.settings.$get()),
    }),
    /** Disabled under two characters, the minimum the API accepts. */
    catalog: (search: string) => queryOptions({
      queryKey: [...keys.catalog, search.trim()],
      queryFn: () => parseResponse(api.catalog.$get({ query: { q: search.trim() } })),
      enabled: search.trim().length >= 2,
      // Reference data, refreshed by a server import.
      staleTime: Infinity,
      refetchOnWindowFocus: false,
    }),
    /** Social providers this deployment accepts: `google`, `microsoft`… */
    signInProviders: () => queryOptions({
      queryKey: ["sign-in-providers"],
      queryFn: () => parseResponse(api.public["sign-in-providers"].$get()),
      staleTime: Infinity,
      refetchOnWindowFocus: false,
    }),
    /** Oldest version of the mobile application still allowed, and where to update it. */
    mobileVersion: () => queryOptions({
      queryKey: ["mobile-version"],
      queryFn: () => parseResponse(api.public.mobile.$get()),
    }),
    /** Calendar opened from a share link, without an account. */
    share: (token: string, week?: string) => queryOptions({
      queryKey: [...keys.share(token), week ?? null],
      queryFn: () => parseResponse(api.public.share[":token"].$get({ param: { token }, query: { week } })),
    }),
  };
};

export type Queries = ReturnType<typeof createQueries>;
