import { sql } from "drizzle-orm";
import {
  bigint, boolean, check, date, index, integer, jsonb, numeric, pgEnum, pgTable, smallint, text, time, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import { session, user } from "./auth-schema.js";

const id = () => uuid().defaultRandom().primaryKey();
const at = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => at("created_at").defaultNow().notNull();
const updatedAt = () => at("updated_at").defaultNow().notNull().$onUpdate(() => new Date());
const userRef = (name: string) => uuid(name).references(() => user.id, { onDelete: "cascade" });
// 64 hexadecimal characters from two random UUIDs: no extension needed.
const secretToken = sql`replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')`;

export const memberRole = pgEnum("member_role", ["owner", "admin", "editor", "viewer"]);
export const stockDecrement = pgEnum("stock_decrement", ["pillbox", "daily"]);
export const timeOfDay = pgEnum("time_of_day", ["morning", "noon", "afternoon", "evening", "bedtime"]);
// The form gives the unit intakes and stock are counted in: tablets, millilitres, puffs…
export const medicineForm = pgEnum("medicine_form", ["tablet", "capsule", "sachet", "syrup", "drops", "inhaler", "injection", "patch", "cream", "suppository", "other"]);
export const linkKind = pgEnum("link_kind", ["share", "ics"]);
export const movementReason = pgEnum("movement_reason", [
  "initial", "refill", "correction", "daily_intake", "pillbox_fill", "pillbox_restore", "missed_intake",
]);
/** How often a medicine that stays under its threshold is told again. */
export const lowStockRepeat = pgEnum("low_stock_repeat", ["once", "daily", "weekly"]);
export const pushProvider = pgEnum("push_provider", ["expo", "fcm"]);
export const devicePlatform = pgEnum("device_platform", ["ios", "android", "web"]);
export const notificationType = pgEnum("notification_type", [
  "low_stock", "invitation_received", "invitation_accepted", "invitation_declined",
  "member_left", "member_removed", "pillbox_filled",
]);

/** Preferences of an account. Identity (name, e-mail, picture) lives in the auth `user` table only. */
export const userSettings = pgTable("user_settings", {
  userId: userRef("user_id").primaryKey(),
  emailEnabled: boolean("email_enabled").default(true).notNull(),
  pushEnabled: boolean("push_enabled").default(true).notNull(),
  smsEnabled: boolean("sms_enabled").default(false).notNull(),
  phone: text(),
  notificationTime: time("notification_time").default("08:00:00").notNull(),
  // Where that time is read (`Europe/Brussels`), as last given by a device of the user.
  timeZone: text("time_zone"),
  // Language of the client the person used last: reminders are written without a page to tell it.
  language: text(),
  lowStockRepeat: lowStockRepeat("low_stock_repeat").default("daily").notNull(),
  // Day the person prepares the pillbox, 1 (Monday) to 7: a reminder goes that day when it is
  // not filled yet. Empty for no reminder. Sunday unless chosen: the pillbox of the coming week.
  pillboxDay: smallint("pillbox_day").default(7),
  // When this person takes what is planned for each moment of the day, as `HH:MM`: a calendar
  // only says "morning". Shown by the widgets of a phone.
  momentTimes: jsonb("moment_times").$type<Record<(typeof timeOfDay.enumValues)[number], string>>()
    .default({ morning: "08:00", noon: "12:00", afternoon: "16:00", evening: "19:00", bedtime: "22:00" }).notNull(),
  // Medicines are not named where a locked phone shows them.
  hideNames: boolean("hide_names").default(false).notNull(),
  // The guided visit was read or skipped: kept with the account, so a new device does not show it again.
  tourDone: boolean("tour_done").default(false).notNull(),
  // Last day, where the person lives, the reminders job looked at what to tell this account.
  remindedOn: date("reminded_on"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [check("user_settings_pillbox_day", sql`${t.pillboxDay} between 1 and 7`)]);

export const calendars = pgTable("calendars", {
  id: id(),
  name: text().notNull(),
  stockDecrement: stockDecrement("stock_decrement").default("pillbox").notNull(),
  // In `daily` mode, the last day whose tablets the scheduled job took out of the stock.
  // Empty until its first pass, and again whenever the mode changes: the count starts anew.
  stockDecreasedThrough: date("stock_decreased_through"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  // Set while the calendar is in the trash; a scheduled job erases it afterwards.
  deletedAt: at("deleted_at"),
});

/**
 * Who can use a calendar. The owner is a member too, so every access check is one
 * lookup here. A row without `userId` is an invitation sent to an e-mail address that
 * has no account yet; `acceptedAt` is empty until the person accepts. An invitation is
 * accepted by the account it names, never through a secret link.
 */
export const calendarMembers = pgTable("calendar_members", {
  id: id(),
  calendarId: uuid("calendar_id").notNull().references(() => calendars.id, { onDelete: "cascade" }),
  userId: userRef("user_id"),
  invitedEmail: text("invited_email"),
  role: memberRole().notNull(),
  notificationsEnabled: boolean("notifications_enabled").default(true).notNull(),
  invitedBy: uuid("invited_by").references(() => user.id, { onDelete: "set null" }),
  acceptedAt: at("accepted_at"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex("calendar_members_user_key").on(t.calendarId, t.userId),
  uniqueIndex("calendar_members_email_key").on(t.calendarId, sql`lower(${t.invitedEmail})`),
  uniqueIndex("calendar_members_one_owner").on(t.calendarId).where(sql`${t.role} = 'owner'`),
  index("calendar_members_user_idx").on(t.userId),
  check("calendar_members_target", sql`${t.userId} is not null or ${t.invitedEmail} is not null`),
]);

/** Access without an account: a read-only share page or an ICS feed. Revoking deletes the row. */
export const calendarLinks = pgTable("calendar_links", {
  id: id(),
  calendarId: uuid("calendar_id").notNull().references(() => calendars.id, { onDelete: "cascade" }),
  kind: linkKind().notNull(),
  token: text().default(secretToken).notNull().unique(),
  // A link is a credential: it goes with the account that made it.
  createdBy: userRef("created_by").notNull(),
  expiresAt: at("expires_at"),
  lastAccessedAt: at("last_accessed_at"),
  lastUserAgent: text("last_user_agent"),
  createdAt: createdAt(),
}, (t) => [index("calendar_links_calendar_idx").on(t.calendarId)]);

export const medicines = pgTable("medicines", {
  id: id(),
  calendarId: uuid("calendar_id").notNull().references(() => calendars.id, { onDelete: "cascade" }),
  name: text().notNull(),
  form: medicineForm().default("tablet").notNull(),
  // Whether the weekly pillbox holds it: a syrup or an inhaler is taken but never put in it.
  inPillbox: boolean("in_pillbox").default(true).notNull(),
  // Strength of one unit, in milligrams; 2.5 mg and 0.25 mg tablets exist.
  doseMg: numeric("dose_mg", { precision: 9, scale: 3, mode: "number" }),
  // Units of the form in a full box or bottle; 0 when stock is not tracked for this medicine.
  boxCapacity: integer("box_capacity").default(0).notNull(),
  stockAlertThreshold: integer("stock_alert_threshold").default(0).notNull(),
  fmdCode: text("fmd_code"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: at("deleted_at"),
}, (t) => [
  index("medicines_calendar_idx").on(t.calendarId),
  check("medicines_capacity", sql`${t.boxCapacity} >= 0 and ${t.stockAlertThreshold} >= 0`),
]);

/** When a medicine is taken: every `intervalDays` days from `startDate`, at one time of day. */
export const medicineSchedules = pgTable("medicine_schedules", {
  id: id(),
  medicineId: uuid("medicine_id").notNull().references(() => medicines.id, { onDelete: "cascade" }),
  timeOfDay: timeOfDay("time_of_day").notNull(),
  intervalDays: integer("interval_days").default(1).notNull(),
  // Counted in the unit of the medicine's form; the name dates from when all were tablets.
  tabletCount: numeric("tablet_count", { precision: 6, scale: 2, mode: "number" }).notNull(),
  startDate: date("start_date"),
  endDate: date("end_date"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index("medicine_schedules_medicine_idx").on(t.medicineId),
  check("medicine_schedules_values", sql`${t.intervalDays} > 0 and ${t.tabletCount} > 0`),
  check("medicine_schedules_dates", sql`${t.endDate} is null or ${t.startDate} is null or ${t.endDate} >= ${t.startDate}`),
]);

/** A weekly pillbox prepared for a calendar; restoring it gives the tablets back. */
export const pillboxFills = pgTable("pillbox_fills", {
  id: id(),
  calendarId: uuid("calendar_id").notNull().references(() => calendars.id, { onDelete: "cascade" }),
  weekStart: date("week_start").notNull(),
  preparedBy: uuid("prepared_by").references(() => user.id, { onDelete: "set null" }),
  preparedAt: at("prepared_at").defaultNow().notNull(),
  restoredAt: at("restored_at"),
}, (t) => [
  index("pillbox_fills_calendar_idx").on(t.calendarId, t.weekStart),
  // One pillbox in use per week: two simultaneous requests cannot take the tablets twice.
  uniqueIndex("pillbox_fills_one_active").on(t.calendarId, t.weekStart).where(sql`${t.restoredAt} is null`),
]);

/** Every change of stock. The stock of a medicine is the sum of its movements. */
export const stockMovements = pgTable("stock_movements", {
  id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  medicineId: uuid("medicine_id").notNull().references(() => medicines.id, { onDelete: "cascade" }),
  delta: numeric({ precision: 10, scale: 2, mode: "number" }).notNull(),
  reason: movementReason().notNull(),
  pillboxFillId: uuid("pillbox_fill_id").references(() => pillboxFills.id, { onDelete: "set null" }),
  // The intake a `missed_intake` movement gives back; empty for those imported from the previous model.
  intakeDate: date("intake_date"),
  timeOfDay: timeOfDay("time_of_day"),
  // Empty for movements made by a scheduled job.
  createdBy: uuid("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [
  index("stock_movements_medicine_idx").on(t.medicineId, t.createdAt),
  // Two members reporting the same missed intake must not give it back twice.
  uniqueIndex("stock_movements_one_missed").on(t.medicineId, t.intakeDate, t.timeOfDay).where(sql`${t.reason} = 'missed_intake'`),
  check("stock_movements_delta", sql`${t.delta} <> 0`),
]);

export const notifications = pgTable("notifications", {
  id: id(),
  userId: userRef("user_id").notNull(),
  type: notificationType().notNull(),
  calendarId: uuid("calendar_id").references(() => calendars.id, { onDelete: "cascade" }),
  medicineId: uuid("medicine_id").references(() => medicines.id, { onDelete: "cascade" }),
  actorId: uuid("actor_id").references(() => user.id, { onDelete: "set null" }),
  // Values shown in the message that must survive the deletion of what they describe.
  data: jsonb().default({}).notNull(),
  readAt: at("read_at"),
  createdAt: createdAt(),
}, (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)]);

/**
 * What the reminders job told someone, so that it is not told again too soon: a medicine to
 * buy again (`medicineId`), or the pillbox of a week to fill (`week`). The rows of a medicine
 * go when it is bought again.
 */
export const reminders = pgTable("reminders", {
  id: id(),
  userId: userRef("user_id").notNull(),
  calendarId: uuid("calendar_id").notNull().references(() => calendars.id, { onDelete: "cascade" }),
  medicineId: uuid("medicine_id").references(() => medicines.id, { onDelete: "cascade" }),
  week: date(),
  sentAt: at("sent_at").defaultNow().notNull(),
}, (t) => [index("reminders_user_idx").on(t.userId, t.calendarId)]);

export const pushDevices = pgTable("push_devices", {
  token: text().primaryKey(),
  userId: userRef("user_id").notNull(),
  // A phone is reached for as long as the sign-in that registered it lasts: signing out, a
  // password reset or an expired session end it by themselves, whatever the phone manages
  // to tell. Null for devices carried over from the previous version: nothing is sent to them
  // until their application signs in.
  sessionId: uuid("session_id").references(() => session.id, { onDelete: "cascade" }),
  provider: pushProvider().notNull(),
  platform: devicePlatform(),
  projectId: text("project_id"),
  deviceName: text("device_name"),
  // Apple's address of this iPhone for what is to be taken now (`src/apns.ts`), and until when it
  // was told: a phone that has just signed in is not told of the past.
  activityToken: text("activity_token"),
  activityShownThrough: at("activity_shown_through").defaultNow().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("push_devices_user_idx").on(t.userId)]);

/**
 * Reference list of medicines, searched when adding a medicine. One row per pack, refreshed from
 * public national lists (`src/catalog`). Medicines point to it by the text of `fmdCode` only:
 * replacing its rows breaks nothing.
 */
export const medicineCatalog = pgTable("medicine_catalog", {
  id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  // The list a row comes from (`be`, `fr`) and what names the pack there, so that a refresh
  // updates it. Both are null for rows copied from Supabase, until the first refresh replaces them.
  source: text(),
  sourceKey: text("source_key"),
  // Whether the pack is sold today. Null when the list does not tell. A pack no longer sold
  // stays: someone may still hold such a box.
  marketed: boolean(),
  name: text(),
  dose: text(),
  pharmaceuticalForm: text("pharmaceutical_form"),
  administrationRoute: text("administration_route"),
  packaging: text(),
  activeSubstance: text("active_substance"),
  atcCode: text("atc_code"),
  cnkCode: text("cnk_code"),
  fmdCode: text("fmd_code"),
  leafletUrlFr: text("leaflet_url_fr"),
  leafletUrlNl: text("leaflet_url_nl"),
  leafletUrlDe: text("leaflet_url_de"),
  spcUrl: text("spc_url"),
  rmpSummaryUrlFr: text("rmp_summary_url_fr"),
  rmpSummaryUrlNl: text("rmp_summary_url_nl"),
  rmpSummaryUrlDe: text("rmp_summary_url_de"),
  leafletPublishedOn: date("leaflet_published_on"),
  leafletApprovedOn: date("leaflet_approved_on"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index("medicine_catalog_fmd_idx").on(t.fmdCode),
  index("medicine_catalog_cnk_idx").on(t.cnkCode),
  // The search compares names in lower case, by their beginning.
  index("medicine_catalog_search_idx").using("btree", sql`lower(${t.name}) text_pattern_ops`),
  uniqueIndex("medicine_catalog_source_key_idx").on(t.source, t.sourceKey),
]);

/** When each list of the catalog was last read, so that a restart does not download it again. */
export const catalogSources = pgTable("catalog_sources", {
  source: text().primaryKey(),
  // Last attempt, failed or not: a list that keeps failing is not asked for at every pass.
  checkedAt: at("checked_at").notNull(),
  refreshedAt: at("refreshed_at"),
  rows: integer(),
});
