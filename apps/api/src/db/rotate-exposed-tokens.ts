import { fileURLToPath } from "node:url";
import pg from "pg";

type Queryable = { query: (text: string, values?: unknown[]) => Promise<{ rowCount: number | null }> };

/**
 * Invalidates every secret token created before `before`, for use after a leak of
 * the database content. Links that can be rebuilt by their owner are regenerated
 * (ICS feeds, calendar shares); the rest is deleted (public share links, pending
 * invitations, push tokens, which devices register again by themselves).
 */
export async function rotateExposedTokens(target: Queryable, before: Date) {
  const run = async (text: string) => (await target.query(text, [before])).rowCount ?? 0;
  return {
    icsTokensRegenerated: await run(
      `update ics_tokens set token = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') where created_at < $1`,
    ),
    sharedCalendarTokensRegenerated: await run(
      `update shared_calendars set token = gen_random_uuid() where created_at < $1`,
    ),
    sharedTokensDeleted: await run(`delete from shared_tokens where created_at < $1`),
    pendingInvitationsDeleted: await run(
      `delete from invitations where created_at < $1 and accepted_at is null`,
    ),
    pushTokensDeleted: await run(`delete from push_tokens where created_at < $1`),
  };
}

// Usage: DATABASE_URL=... npx tsx src/db/rotate-exposed-tokens.ts 2026-01-01
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const before = new Date(process.argv[2] ?? "");
  if (Number.isNaN(before.getTime())) throw new Error("Usage: rotate-exposed-tokens.ts <ISO date>");
  const target = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await target.connect();
  try {
    await target.query("begin");
    console.log(await rotateExposedTokens(target, before));
    await target.query("commit");
  } catch (error) {
    await target.query("rollback");
    throw error;
  } finally {
    await target.end();
  }
}
