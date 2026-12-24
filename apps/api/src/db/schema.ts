import { pgTable, foreignKey, uuid, boolean, timestamp, unique, check, text, index, date, integer, doublePrecision, jsonb, uniqueIndex, time } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"
import { user } from "./auth-schema.js"



export const sharedCalendarSettings = pgTable("shared_calendar_settings", {
	sharedCalendarId: uuid("shared_calendar_id").primaryKey().notNull(),
	notificationsEnabled: boolean("notifications_enabled").default(true).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
}, (table) => [
	foreignKey({
			columns: [table.sharedCalendarId],
			foreignColumns: [sharedCalendars.id],
			name: "shared_calendar_settings_shared_calendar_id_fkey"
		}).onDelete("cascade"),
]);

export const pillboxUses = pgTable("pillbox_uses", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	calendarId: uuid("calendar_id").notNull(),
	preparedAt: timestamp("prepared_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	preparedBy: uuid("prepared_by"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	restoredAt: timestamp("restored_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	foreignKey({
			columns: [table.calendarId],
			foreignColumns: [calendars.id],
			name: "pillbox_uses_calendar_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.preparedBy],
			foreignColumns: [users.id],
			name: "pillbox_uses_prepared_by_fkey"
		}).onDelete("set null"),
]);

export const pushTokens = pgTable("push_tokens", {
	uid: uuid().notNull(),
	token: text().primaryKey().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	deviceName: text("device_name"),
	provider: text().default('fcm').notNull(),
	platform: text(),
	projectId: text("project_id"),
}, (table) => [
	foreignKey({
			columns: [table.uid],
			foreignColumns: [users.id],
			name: "fcm_tokens_uid_fkey"
		}).onDelete("cascade"),
	unique("fcm_tokens_uid_token_unique").on(table.uid, table.token),
	check("fcm_tokens_platform_check", sql`platform = ANY (ARRAY['ios'::text, 'android'::text, 'web'::text])`),
	check("fcm_tokens_provider_check", sql`provider = ANY (ARRAY['expo'::text, 'fcm'::text])`),
]);

export const sharedTokens = pgTable("shared_tokens", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	calendarId: uuid("calendar_id").notNull(),
	expiresAt: timestamp("expires_at", { withTimezone: true, mode: 'string' }),
	ownerUid: uuid("owner_uid").notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	deletedAt: timestamp("deleted_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	foreignKey({
			columns: [table.calendarId],
			foreignColumns: [calendars.id],
			name: "shared_tokens_calendar_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.ownerUid],
			foreignColumns: [users.id],
			name: "shared_tokens_owner_uid_fkey"
		}).onDelete("cascade"),
]);

export const medicamentsAfmps = pgTable("medicaments_afmps", {
	name: text(),
	dose: text(),
	formePharmaceutique: text("forme_pharmaceutique"),
	voieAdministration: text("voie_administration"),
	conditionnement: text(),
	substanceActive: text("substance_active"),
	codeAtc: text("code_atc"),
	codeCnk: text("code_cnk"),
	codeFmd: text("code_fmd"),
	urlNoticeFr: text("url_notice_fr"),
	urlNoticeNl: text("url_notice_nl"),
	urlNoticeDe: text("url_notice_de"),
	urlRcp: text("url_rcp"),
	urlSummaryRmpFr: text("url_summary_rmp_fr"),
	urlSummaryRmpNl: text("url_summary_rmp_nl"),
	urlSummaryRmpDe: text("url_summary_rmp_de"),
	dateDernierePublicationRcpNotice: date("date_derniere_publication_rcp_notice"),
	dateDerniereApprobationRcpNotice: date("date_derniere_approbation_rcp_notice"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
}, (table) => [
	index("idx_medicaments_afmps_name_pattern").using("btree", table.name.asc().nullsLast().op("text_pattern_ops")),
	unique("medicaments_afmps_code_fmd_key").on(table.codeFmd),
]);

export const medicineBoxConditions = pgTable("medicine_box_conditions", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	boxId: uuid("box_id").notNull(),
	timeOfDay: text("time_of_day").default('morning').notNull(),
	intervalDays: integer("interval_days").default(1).notNull(),
	startDate: date("start_date"),
	tabletCount: doublePrecision("tablet_count").notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	deletedAt: timestamp("deleted_at", { withTimezone: true, mode: 'string' }),
	maxDate: timestamp("max_date", { withTimezone: true, mode: 'string' }),
}, (table) => [
	foreignKey({
			columns: [table.boxId],
			foreignColumns: [medicineBoxes.id],
			name: "medicine_box_conditions_box_id_fkey"
		}).onDelete("cascade"),
	check("medicine_box_conditions_time_of_day_check", sql`time_of_day = ANY (ARRAY['morning'::text, 'noon'::text, 'evening'::text])`),
]);

export const notifications = pgTable("notifications", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	userId: uuid("user_id").notNull(),
	type: text(),
	content: jsonb(),
	read: boolean().default(false).notNull(),
	timestamp: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
	senderUid: uuid("sender_uid"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	sharedCalendarId: uuid("shared_calendar_id"),
	calendarId: uuid("calendar_id"),
	medicationId: uuid("medication_id"),
}, (table) => [
	foreignKey({
			columns: [table.calendarId],
			foreignColumns: [calendars.id],
			name: "notifications_calendar_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.medicationId],
			foreignColumns: [medicineBoxes.id],
			name: "notifications_medication_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.senderUid],
			foreignColumns: [users.id],
			name: "notifications_sender_uid_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.sharedCalendarId],
			foreignColumns: [sharedCalendars.id],
			name: "notifications_shared_calendar_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "notifications_user_id_fkey"
		}).onDelete("cascade"),
]);

export const invitations = pgTable("invitations", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	calendarId: uuid("calendar_id").notNull(),
	invitedEmail: text("invited_email"),
	role: text().default('write').notNull(),
	token: uuid().defaultRandom().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	acceptedAt: timestamp("accepted_at", { withTimezone: true, mode: 'string' }),
	deletedAt: timestamp("deleted_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	index("invitations_calendar_id_idx").using("btree", table.calendarId.asc().nullsLast().op("uuid_ops")),
	uniqueIndex("invitations_token_idx").using("btree", table.token.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.calendarId],
			foreignColumns: [calendars.id],
			name: "invitations_calendar_id_fkey"
		}).onDelete("cascade"),
	unique("invitations_token_key").on(table.token),
	check("invitations_role_check", sql`role = ANY (ARRAY['read'::text, 'write'::text, 'admin'::text])`),
]);

export const medicineBoxes = pgTable("medicine_boxes", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	calendarId: uuid("calendar_id").notNull(),
	name: text().notNull(),
	stockQuantity: doublePrecision("stock_quantity").default(sql`'0'`).notNull(),
	stockAlertThreshold: integer("stock_alert_threshold").default(0).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	boxCapacity: integer("box_capacity").default(0).notNull(),
	dose: integer(),
	deletedAt: timestamp("deleted_at", { withTimezone: true, mode: 'string' }),
	codeFmd: text("code_fmd"),
}, (table) => [
	foreignKey({
			columns: [table.codeFmd],
			foreignColumns: [medicamentsAfmps.codeFmd],
			name: "fk_medicine_boxes_code_fmd"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.calendarId],
			foreignColumns: [calendars.id],
			name: "medicine_boxes_calendar_id_fkey"
		}).onDelete("cascade"),
]);

export const sharedCalendars = pgTable("shared_calendars", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	calendarId: uuid("calendar_id").notNull(),
	receiverUid: uuid("receiver_uid").notNull(),
	access: text().default('edit').notNull(),
	acceptedAt: timestamp("accepted_at", { withTimezone: true, mode: 'string' }),
	token: uuid().defaultRandom(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	deletedAt: timestamp("deleted_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	foreignKey({
			columns: [table.calendarId],
			foreignColumns: [calendars.id],
			name: "calendar_shared_users_calendar_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.receiverUid],
			foreignColumns: [users.id],
			name: "calendar_shared_users_receiver_uid_fkey"
		}).onDelete("cascade"),
	unique("shared_calendars_token_key").on(table.token),
]);

export const users = pgTable("users", {
	id: uuid().primaryKey().notNull().references(() => user.id, { onDelete: "cascade" }),
	email: text().notNull(),
	displayName: text("display_name"),
	photoUrl: text("photo_url"),
	role: text().default('user').notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	emailEnabled: boolean("email_enabled").default(true),
	pushEnabled: boolean("push_enabled").default(true),
	smsEnabled: boolean("sms_enabled").default(false).notNull(),
	phone: text(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	notificationTime: time("notification_time").default('08:00:00').notNull(),
}, (table) => [
	foreignKey({
			columns: [table.id],
			foreignColumns: [table.id],
			name: "users_id_fkey"
		}).onDelete("cascade"),
]);

export const icsTokens = pgTable("ics_tokens", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	calendarId: uuid("calendar_id").notNull(),
	ownerUid: uuid("owner_uid").notNull(),
	token: text().default(sql`replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')`).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	lastAccessedAt: timestamp("last_accessed_at", { withTimezone: true, mode: 'string' }),
	lastUserAgent: text("last_user_agent"),
	deletedAt: timestamp("deleted_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	foreignKey({
			columns: [table.calendarId],
			foreignColumns: [calendars.id],
			name: "ics_tokens_calendar_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.ownerUid],
			foreignColumns: [users.id],
			name: "ics_tokens_owner_uid_fkey"
		}).onDelete("cascade"),
	unique("ics_tokens_token_key").on(table.token),
]);

export const calendarSettings = pgTable("calendar_settings", {
	calendarId: uuid("calendar_id").primaryKey().notNull(),
	stockDecrementMethod: text("stock_decrement_method").default('weekly_pillbox').notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	notificationsEnabled: boolean("notifications_enabled").default(true).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.calendarId],
			foreignColumns: [calendars.id],
			name: "calendar_settings_calendar_id_fkey"
		}).onDelete("cascade"),
	check("calendar_settings_stock_decrement_method_chk", sql`stock_decrement_method = ANY (ARRAY['weekly_pillbox'::text, 'daily_midnight'::text])`),
]);

export const calendars = pgTable("calendars", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	ownerUid: uuid("owner_uid").notNull(),
	name: text().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	deletedAt: timestamp("deleted_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	foreignKey({
			columns: [table.ownerUid],
			foreignColumns: [users.id],
			name: "calendars_owner_uid_fkey"
		}).onDelete("cascade"),
]);
