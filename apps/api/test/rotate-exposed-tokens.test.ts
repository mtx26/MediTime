import { afterAll, expect, test } from "vitest";
import { pool } from "../src/db/client.js";
import { rotateExposedTokens } from "../src/db/rotate-exposed-tokens.js";

afterAll(() => pool.end());

test("tokens created before the date are regenerated or deleted, later ones are untouched", async () => {
  const one = async (text: string, values: unknown[] = []) => (await pool.query(text, values)).rows[0];
  const owner = await one(`insert into "user" (name, email) values ('O', 'owner@rotate.test') returning id`);
  const receiver = await one(`insert into "user" (name, email) values ('R', 'receiver@rotate.test') returning id`);
  await pool.query(`insert into users (id, email) values ($1, 'owner@rotate.test'), ($2, 'receiver@rotate.test')`, [owner.id, receiver.id]);
  const calendars = (
    await pool.query(`insert into calendars (owner_uid, name) values ($1, 'old'), ($1, 'new') returning id`, [owner.id])
  ).rows;

  const dates = ["2025-06-01", "2026-06-01"];
  const before: Record<string, string[]> = { ics: [], shared: [] };
  for (const [i, date] of dates.entries()) {
    const calendarId = calendars[i].id;
    before.ics.push((await one(`insert into ics_tokens (calendar_id, owner_uid, created_at) values ($1, $2, $3) returning token`, [calendarId, owner.id, date])).token);
    before.shared.push((await one(`insert into shared_calendars (calendar_id, receiver_uid, created_at) values ($1, $2, $3) returning token`, [calendarId, receiver.id, date])).token);
    await pool.query(`insert into shared_tokens (calendar_id, owner_uid, created_at) values ($1, $2, $3)`, [calendarId, owner.id, date]);
    await pool.query(`insert into invitations (calendar_id, invited_email, created_at) values ($1, $2, $3)`, [calendarId, `pending-${i}@rotate.test`, date]);
    await pool.query(`insert into invitations (calendar_id, invited_email, created_at, accepted_at) values ($1, $2, $3, now())`, [calendarId, `accepted-${i}@rotate.test`, date]);
    await pool.query(`insert into push_tokens (uid, token, created_at) values ($1, $2, $3)`, [owner.id, `push-${i}`, date]);
  }

  expect(await rotateExposedTokens(pool, new Date("2026-01-01"))).toEqual({
    icsTokensRegenerated: 1,
    sharedCalendarTokensRegenerated: 1,
    sharedTokensDeleted: 1,
    pendingInvitationsDeleted: 1,
    pushTokensDeleted: 1,
  });

  const ics = (await pool.query(`select token from ics_tokens where owner_uid = $1 order by created_at`, [owner.id])).rows.map((r) => r.token);
  expect(ics[0]).not.toBe(before.ics[0]);
  expect(ics[0]).toMatch(/^[0-9a-f]{64}$/);
  expect(ics[1]).toBe(before.ics[1]);

  const shared = (await pool.query(`select token from shared_calendars where receiver_uid = $1 order by created_at`, [receiver.id])).rows.map((r) => r.token);
  expect(shared[0]).not.toBe(before.shared[0]);
  expect(shared[1]).toBe(before.shared[1]);

  const count = async (table: string) => (await one(`select count(*)::int as n from ${table}`)).n;
  expect(await count("shared_tokens")).toBe(1);
  expect(await count("invitations")).toBe(3);
  expect(await count("push_tokens")).toBe(1);
});
