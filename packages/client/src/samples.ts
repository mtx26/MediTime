import { QueryClient, type QueryKey } from "@tanstack/react-query";
import { addDays, type Day, today, weekDays } from "./days";
import type { Queries } from "./queries";
import { defaultMomentTimes } from "./widgets";

/** What a query of the API answers. */
type Data<K extends keyof Queries> = ReturnType<Queries[K]> extends { queryFn?: infer Fn } ? (Fn extends (...args: never[]) => infer Answer ? Awaited<Answer> : never) : never;

/**
 * Filler in the shape of the API's answers, for the page drawn while its own data is on the way.
 * Nothing of it is ever read: only its lengths show, as grey bars. Its ids are never sent.
 */
const id = (n: number) => `sample-${n}`;
const none = { startDate: null, endDate: null, intervalDays: 1 };

const calendars: Data<"calendars"> = ["Sample calendar", "Another one", "A third calendar"].map((name, n) => ({ id: id(n), name, stockDecrement: "daily", role: n ? "editor" : "owner", deletedAt: null }));

const medicines: Data<"medicines"> = [
  { name: "Samplemed", doseMg: 500, stock: 24, schedules: [{ timeOfDay: "morning" as const, tabletCount: 1 }, { timeOfDay: "evening" as const, tabletCount: 1 }] },
  { name: "Fillerine", doseMg: 75, stock: 18, schedules: [{ timeOfDay: "noon" as const, tabletCount: 1 }] },
  { name: "Placeholdine", doseMg: 20, stock: 27, schedules: [{ timeOfDay: "evening" as const, tabletCount: 1 }] },
].map((medicine, n) => ({
  ...medicine, id: id(n), form: "tablet", inPillbox: true, boxCapacity: 30, stockAlertThreshold: 7, fmdCode: null, deletedAt: null,
  schedules: medicine.schedules.map((schedule, m) => ({ ...none, ...schedule, id: id(n * 10 + m) })),
}));

/** The intakes of the week of this day. */
export function sampleIntakes(day: Day): Data<"schedule">["intakes"] {
  return weekDays(day).flatMap((date) => medicines.flatMap(({ id: medicineId, name, form, inPillbox, doseMg, schedules }) => schedules.map(({ timeOfDay, tabletCount }) => ({ date, timeOfDay, medicineId, name, form, inPillbox, doseMg, tabletCount }))));
}

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

const members: Data<"members"> = [
  { role: "owner" as const, name: "Sample Person", email: "person@sample.invalid", acceptedAt: ago(30) },
  { role: "editor" as const, name: "Another Member", email: "another.member@sample.invalid", acceptedAt: ago(9) },
  { role: "viewer" as const, name: null, email: "someone.invited@sample.invalid", acceptedAt: null },
].map((member, n) => ({ ...member, id: id(n), userId: member.acceptedAt && id(n), image: null }));

const notifications: Data<"notifications"> = (["invitation_accepted", "pillbox_filled", "member_left"] as const).map((type, n) => ({
  id: id(n), type, data: { calendarName: calendars[n].name, actorName: members[n].name }, readAt: ago(n), createdAt: ago(n), calendarId: null, medicineId: null,
}));

const settings: Data<"settings"> = {
  emailEnabled: true, pushEnabled: true, smsEnabled: false, phone: null, notificationTime: "08:00:00", timeZone: null, language: null, lowStockRepeat: "once", pillboxDay: null,
  momentTimes: defaultMomentTimes, hideNames: false,
  // The guided visit never opens on a page that is not there yet.
  tourDone: true,
};

/** An invitation, for the page that answers one: the list of those waiting is empty, as it most often is. */
export const invitation: Data<"invitations">[number] = { id: id(0), calendarId: id(0), calendarName: calendars[0].name, role: "editor", invitedBy: members[0].name, createdAt: ago(1) };

/** A link that opens the calendar without an account: the list of them is empty, as it most often is. */
export const link: Data<"links">[number] = { id: id(0), calendarId: id(0), kind: "share", token: id(0), createdBy: id(0), expiresAt: null, lastAccessedAt: null, lastUserAgent: null, createdAt: ago(1) };

/** What was deleted, for the page that gives it back. */
export const deleted = medicines.slice(0, 2).map(({ id, name }) => ({ id, name, deletedAt: ago(2) }));

/** What giving back a few days of a medicine would change. */
export const preview: Data<"missedIntakesPreview"> = { stock: 12, tablets: 2, intakes: [{ date: today(), timeOfDay: "morning", tabletCount: 1 }, { date: today(), timeOfDay: "evening", tabletCount: 1 }] };

/** The filler a query would get: by the shape of its key, whatever the ids in it. Undefined for a query no page waits for. */
function sampleOf([root, second, kind, detail]: QueryKey): unknown {
  const trashed = (part: unknown) => (part as { trash?: boolean } | undefined)?.trash;
  const week = (day: unknown) => (typeof day === "string" ? day : today());
  if (root === "calendars") return trashed(second) ? [] : calendars;
  if (root === "share") return { name: calendars[0].name, weekStart: weekDays(week(kind))[0], intakes: sampleIntakes(week(kind)), medicines: [] } satisfies Data<"share">;
  if (root === "notifications") return notifications;
  if (root === "settings") return settings;
  if (root === "invitations" || root === "devices") return [];
  if (root === "sign-in-providers") return ["google"];
  // Ways to sign in, read from the session server: a password alone.
  if (root === "accounts") return [{ id: id(0), provider: "credential" }];
  if (root !== "calendar") return undefined;
  switch (kind) {
    case "details": return { ...calendars[0], deletedAt: null } satisfies Data<"calendar">;
    case "medicines": return trashed(detail) ? [] : medicines;
    case "schedule": return { weekStart: weekDays(week(detail))[0], intakes: sampleIntakes(week(detail)) } satisfies Data<"schedule">;
    case "pillbox-history": return [1, 2, 3].map((n) => ({ id: id(n), weekStart: addDays(weekDays(today())[0], -7 * n), preparedByName: members[0].name, preparedAt: ago(7 * n), tablets: 42 })) satisfies Data<"pillboxHistory">;
    case "members": return members;
    case "agenda": return medicines.map(({ id: medicineId, name, doseMg }, n) => ({ medicineId, name, doseMg, date: addDays(today(), 5 * n + 3) })) satisfies Data<"agenda">;
    case "missed-intakes": case "links": case "stock": return [];
    default: return undefined;
  }
}

/**
 * The cache of a page drawn as a skeleton: every query finds its filler there and asks nothing,
 * and no change leaves. A sample id can therefore not reach the API, whatever the page does with it.
 */
export const sampleClient = new QueryClient();
const asked = sampleClient.defaultQueryOptions.bind(sampleClient);
const changed = sampleClient.defaultMutationOptions.bind(sampleClient);
sampleClient.defaultQueryOptions = ((options: { queryKey: QueryKey }) => asked({ ...options, enabled: false, initialData: () => sampleOf(options.queryKey), gcTime: 0 })) as typeof asked;
sampleClient.defaultMutationOptions = ((options?: object) => changed({ ...options, mutationFn: () => new Promise<never>(() => undefined) })) as typeof changed;
