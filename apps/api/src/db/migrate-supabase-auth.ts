import { fileURLToPath } from "node:url";
import pg from "pg";

// Supabase names differ from Better Auth's for these providers.
const providerNames: Record<string, string> = { azure: "microsoft" };

type Queryable = { query: (text: string, values?: unknown[]) => Promise<{ rows: any[] }> };

/**
 * Copies Supabase Auth accounts into the Better Auth tables, keeping user ids,
 * bcrypt password hashes and OAuth identities. Safe to run again: rows already
 * copied are left untouched. Deleted and anonymous accounts are not copied.
 * Run it after the public data is imported: existing profiles are kept as they are.
 */
export async function migrateSupabaseAuth(source: Queryable, target: Queryable) {
  const { rows: sourceUsers } = await source.query(`
    select id, email, encrypted_password, email_confirmed_at, created_at, updated_at,
           coalesce(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name', '') as name,
           raw_user_meta_data->>'avatar_url' as image
    from auth.users
    where deleted_at is null and email is not null and not coalesce(is_anonymous, false)`);
  const { rows: identities } = await source.query(`
    select user_id, provider, coalesce(provider_id, identity_data->>'sub') as account_id, created_at, updated_at
    from auth.identities where provider <> 'email'`);

  let users = 0;
  let accounts = 0;
  const account = async (userId: string, provider: string, accountId: string, password: string | null, created: Date, updated: Date) => {
    const { rows } = await target.query(
      `insert into account (account_id, provider_id, user_id, password, created_at, updated_at)
       select $1, $2, $3, $4, $5, $6
       where exists (select 1 from "user" where id = $3)
         and not exists (select 1 from account where provider_id = $2 and account_id = $1)
       returning id`,
      [accountId, provider, userId, password, created, updated],
    );
    accounts += rows.length;
  };

  for (const u of sourceUsers) {
    const { rows } = await target.query(
      `insert into "user" (id, name, email, email_verified, image, created_at, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7) on conflict do nothing returning id`,
      [u.id, u.name, u.email.toLowerCase(), u.email_confirmed_at !== null, u.image, u.created_at, u.updated_at],
    );
    users += rows.length;
    // Accounts that never completed their profile get one, like accounts created here.
    await target.query(
      `insert into users (id, email, display_name, photo_url) values ($1, $2, nullif($3, ''), $4) on conflict do nothing`,
      [u.id, u.email.toLowerCase(), u.name, u.image],
    );
    if (u.encrypted_password) {
      await account(u.id, "credential", u.id, u.encrypted_password, u.created_at, u.updated_at);
    }
  }
  for (const i of identities) {
    if (!i.account_id) continue;
    await account(i.user_id, providerNames[i.provider] ?? i.provider, i.account_id, null, i.created_at, i.updated_at);
  }
  return { users, accounts };
}

// SUPABASE_DB_URL: source (read only). DATABASE_URL: target, already migrated.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const source = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
  const target = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await source.connect();
  await target.connect();
  try {
    await target.query("begin");
    console.log(await migrateSupabaseAuth(source, target));
    await target.query("commit");
  } catch (error) {
    await target.query("rollback");
    throw error;
  } finally {
    await source.end();
    await target.end();
  }
}
