import { readFileSync } from "node:fs";
import bcrypt from "bcryptjs";
import pg from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";
import { pool } from "../src/db/client.js";
import { migrateSupabase } from "../src/db/migrate-supabase.js";
import { post } from "./helpers.js";

// The source is a second database holding the real Supabase schema of the old application.
const sourceUrl = new URL(process.env.DATABASE_URL!);
const sourceName = `${sourceUrl.pathname.slice(1)}_source`;
sourceUrl.pathname = `/${sourceName}`;
let source: pg.Pool;

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"; // owner, password + Google + Microsoft
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"; // receiver of a share
const D = "dddddddd-dddd-4ddd-8ddd-dddddddddddd"; // deleted account
const F = "ffffffff-ffff-4fff-8fff-ffffffffffff"; // former member: share removed
const cal = (n: number) => `c000000${n}-0000-4000-8000-000000000000`;
const box = (n: number) => `b000000${n}-0000-4000-8000-000000000000`;
const OLD = "2025-06-01";
const NEW = "2026-06-01";

beforeAll(async () => {
  // The transformation targets an empty database; other test files left rows behind.
  await pool.query(`truncate "user", calendars, medicine_catalog cascade`);
  await pool.query(`drop database if exists "${sourceName}"`);
  await pool.query(`create database "${sourceName}"`);
  source = new pg.Pool({ connectionString: sourceUrl.href });
  await source.query(`
    do $$ begin
      if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
      if not exists (select from pg_roles where rolname = 'anon') then create role anon; end if;
      if not exists (select from pg_roles where rolname = 'service_role') then create role service_role; end if;
    end $$;
    create schema auth; create schema extensions; create extension pgcrypto schema extensions;
    create table auth.users (id uuid primary key, email text, encrypted_password text, email_confirmed_at timestamptz,
      raw_user_meta_data jsonb, created_at timestamptz default now(), updated_at timestamptz default now(),
      deleted_at timestamptz, is_anonymous boolean default false);
    create table auth.identities (user_id uuid, provider text, provider_id text, identity_data jsonb,
      created_at timestamptz default now(), updated_at timestamptz default now());
    create function auth.uid() returns uuid language sql stable as 'select null::uuid';
    create function auth.jwt() returns jsonb language sql stable as $f$ select '{}'::jsonb $f$;`);
  const schema = readFileSync(new URL("../../../dumps/public_schema.sql", import.meta.url), "utf8");
  // The dump empties search_path for its session: it gets a connection of its own.
  const loader = new pg.Client({ connectionString: sourceUrl.href });
  await loader.connect();
  await loader.query(schema.replace(/^DROP SCHEMA.*$/m, ""));
  await loader.end();

  const hash = await bcrypt.hash("supabase password", 10);
  await source.query(
    `insert into auth.users (id, email, encrypted_password, email_confirmed_at, raw_user_meta_data, deleted_at) values
       ($1, 'Owner@Example.org', $4, now(), '{"full_name": "Meta Name", "avatar_url": "https://img/meta"}', null),
       ($2, 'receiver@example.org', null, now(), '{"name": "Receiver"}', null),
       ($3, 'deleted@example.org', $4, now(), '{}', now()),
       ($5, 'former@example.org', null, now(), '{}', null)`,
    [A, B, D, hash, F],
  );
  await source.query(
    `insert into auth.identities (user_id, provider, provider_id, identity_data) values
       ($1, 'email', 'x', '{}'), ($1, 'google', 'google-sub', '{}'), ($1, 'azure', null, '{"sub": "azure-sub"}'),
       ($2, 'google', 'receiver-sub', '{}'), ($3, 'google', 'deleted-sub', '{}')`,
    [A, B, D],
  );
  await source.query(`
    insert into users (id, email, display_name, sms_enabled, phone, notification_time) values
      ('${A}', 'owner@example.org', 'Profile Name', true, '+32470000000', '07:30'),
      ('${B}', 'receiver@example.org', null, false, null, '08:00'), ('${D}', 'deleted@example.org', null, false, null, '08:00'),
      ('${F}', 'former@example.org', null, false, null, '08:00');
    insert into calendars (id, owner_uid, name, deleted_at) values
      ('${cal(1)}', '${A}', 'Kept', null), ('${cal(2)}', '${A}', 'In old trash', now()), ('${cal(3)}', '${D}', 'Of deleted account', null);
    update calendar_settings set stock_decrement_method = 'daily_midnight', notifications_enabled = false where calendar_id = '${cal(1)}';
    insert into shared_calendars (calendar_id, receiver_uid, access, accepted_at, created_at) values
      ('${cal(1)}', '${B}', 'read', now(), '${OLD}');
    insert into shared_calendars (calendar_id, receiver_uid, access, accepted_at, created_at, deleted_at) values
      ('${cal(1)}', '${F}', 'edit', now(), '${NEW}', now());
    insert into invitations (calendar_id, invited_email, role, created_at) values
      ('${cal(1)}', 'old-pending@example.org', 'write', '${OLD}'), ('${cal(1)}', 'New-Pending@example.org', 'admin', '${NEW}');
    insert into shared_tokens (calendar_id, owner_uid, created_at) values ('${cal(1)}', '${A}', '${OLD}'), ('${cal(1)}', '${A}', '${NEW}');
    insert into ics_tokens (calendar_id, owner_uid, token, created_at) values
      ('${cal(1)}', '${A}', 'old-ics-token', '${OLD}'), ('${cal(1)}', '${A}', 'new-ics-token', '${NEW}'),
      ('${cal(1)}', '${A}', 'undated-ics-token', null), ('${cal(1)}', '${B}', 'member-ics-token', '${NEW}'),
      ('${cal(1)}', '${F}', 'former-member-ics-token', '${NEW}');
    insert into medicine_boxes (id, calendar_id, name, stock_quantity, box_capacity, dose, deleted_at) values
      ('${box(1)}', '${cal(1)}', 'Half tablets', 12.5, 30, 500, null), ('${box(2)}', '${cal(1)}', 'Empty', 0, 0, null, null),
      ('${box(3)}', '${cal(1)}', 'Deleted', 9, 30, null, now()), ('${box(4)}', '${cal(2)}', 'In trashed calendar', 9, 30, null, null);
    insert into medicine_box_conditions (box_id, time_of_day, interval_days, tablet_count, start_date, max_date) values
      ('${box(1)}', 'evening', 2, 0.5, '2026-01-01', '2026-12-31'), ('${box(1)}', 'morning', 1, 0, null, null),
      ('${box(1)}', 'noon', 1, 1, '2026-06-01', '2026-01-01'), ('${box(3)}', 'morning', 1, 1, null, null);
    insert into pillbox_uses (calendar_id, prepared_by, prepared_at) values ('${cal(1)}', '${A}', '2026-06-03 10:00+00');
    insert into notifications (user_id, type, content, read, calendar_id, medication_id, sender_uid) values
      ('${A}', 'low_stock', '{"name": "Half tablets"}', true, '${cal(1)}', '${box(1)}', null),
      ('${A}', 'calendar_invitation_registration', '{}', false, null, null, null);
    insert into push_tokens (uid, token, provider, platform, created_at) values
      ('${A}', 'old-push', 'expo', 'ios', '${OLD}'), ('${A}', 'new-push', 'fcm', 'web', '${NEW}');
    insert into medicaments_afmps (name, code_cnk, code_fmd, forme_pharmaceutique) values ('Dafalgan', '1234567', '05400000000000', 'comprimé');`);
});

afterAll(async () => {
  await source.end();
  await pool.end();
});

const rows = async (text: string) => (await pool.query(text)).rows;

test("a Supabase project is transformed into the new model", async () => {
  const written = await migrateSupabase(source, pool, new Date("2026-01-01"));
  expect(written).toEqual({
    user: 3, account: 4, user_settings: 3, calendars: 1, calendar_members: 3, calendar_links: 5, medicines: 2,
    medicine_schedules: 1, pillbox_fills: 1, stock_movements: 1, notifications: 1, push_devices: 1, medicine_catalog: 1,
  });

  // Identity: the profile shown by the old application wins over provider metadata.
  expect(await rows(`select name, email, image from "user" where id = '${A}'`)).toEqual([
    { name: "Profile Name", email: "owner@example.org", image: "https://img/meta" },
  ]);
  expect((await rows(`select provider_id from account where user_id = '${A}' order by 1`)).map((r) => r.provider_id)).toEqual(["credential", "google", "microsoft"]);
  expect(await rows(`select sms_enabled, phone, notification_time from user_settings where user_id = '${A}'`)).toEqual([
    { sms_enabled: true, phone: "+32470000000", notification_time: "07:30:00" },
  ]);

  // Only the live calendar of a live account is kept, with its settings folded in.
  expect(await rows(`select name, stock_decrement from calendars`)).toEqual([{ name: "Kept", stock_decrement: "daily" }]);
  expect(await rows(`select coalesce(user_id::text, invited_email) as who, role, notifications_enabled, accepted_at is not null as accepted,
                     invitation_token is not null as has_token from calendar_members order by role`)).toEqual([
    { who: A, role: "owner", notifications_enabled: false, accepted: true, has_token: false },
    { who: "new-pending@example.org", role: "admin", notifications_enabled: true, accepted: false, has_token: true },
    { who: B, role: "viewer", notifications_enabled: true, accepted: true, has_token: false },
  ]);

  // Leaked tokens: the old share link is gone, the old ICS token is replaced, recent ones are kept.
  const links = await rows(`select kind, token from calendar_links`);
  expect(links.filter((l) => l.kind === "share")).toHaveLength(1);
  const ics = links.filter((l) => l.kind === "ics").map((l) => l.token);
  // Kept as they are: recent tokens of people who still have access.
  expect(ics).toEqual(expect.arrayContaining(["new-ics-token", "member-ics-token"]));
  // Regenerated: the old one and the one without a creation date. Dropped: the former member's.
  expect(ics.filter((t) => /^[0-9a-f]{64}$/.test(t))).toHaveLength(2);
  expect(ics).toHaveLength(4);
  expect((await rows(`select token from push_devices`)).map((r) => r.token)).toEqual(["new-push"]);

  // Medicines, their valid schedule, and the stock as a first movement.
  expect(await rows(`select name, dose_mg, box_capacity from medicines order by name`)).toEqual([
    { name: "Empty", dose_mg: null, box_capacity: 0 },
    { name: "Half tablets", dose_mg: 500, box_capacity: 30 },
  ]);
  expect(await rows(`select time_of_day, interval_days, tablet_count::float, end_date::text from medicine_schedules`)).toEqual([
    { time_of_day: "evening", interval_days: 2, tablet_count: 0.5, end_date: "2026-12-31" },
  ]);
  expect(await rows(`select medicine_id, delta::float, reason from stock_movements`)).toEqual([
    { medicine_id: box(1), delta: 12.5, reason: "initial" },
  ]);
  expect(await rows(`select week_start::text, prepared_by from pillbox_fills`)).toEqual([{ week_start: "2026-06-01", prepared_by: A }]);
  expect(await rows(`select type, medicine_id, read_at is not null as read, data from notifications`)).toEqual([
    { type: "low_stock", medicine_id: box(1), read: true, data: { name: "Half tablets" } },
  ]);
  expect(await rows(`select name, cnk_code, pharmaceutical_form from medicine_catalog`)).toEqual([
    { name: "Dafalgan", cnk_code: "1234567", pharmaceutical_form: "comprimé" },
  ]);
});

test("a migrated account signs in with its Supabase password", async () => {
  const signIn = (password: string) => post("/api/auth/sign-in/email", { email: "owner@example.org", password });
  expect((await signIn("supabase password")).status).toBe(200);
  expect((await signIn("something else")).status).toBe(401);
  expect((await post("/api/auth/sign-in/email", { email: "deleted@example.org", password: "supabase password" })).status).toBe(401);
});
