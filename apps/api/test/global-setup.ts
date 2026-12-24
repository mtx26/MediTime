import pg from "pg";

// Every run starts from an empty database, so the migrations themselves are under test.
export default async function setup() {
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (!url.pathname.endsWith("_test")) {
    throw new Error("Tests wipe the database: DATABASE_URL must name one ending in _test");
  }
  const client = new pg.Client({ connectionString: url.href });
  await client.connect();
  await client.query(
    "DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS drizzle CASCADE; CREATE SCHEMA public",
  );
  await client.end();

  const { runMigrations } = await import("../src/db/migrate.js");
  const { pool } = await import("../src/db/client.js");
  await runMigrations();
  await pool.end();
}
