import { fileURLToPath } from "node:url";
import { and, eq, getTableColumns, lt, or, sql } from "drizzle-orm";
import { sources, type CatalogRow } from "../catalog/sources.js";
import { lines } from "../catalog/text.js";
import type { Db } from "../db/client.js";
import { catalogSources, medicineCatalog } from "../db/schema.js";

export type CatalogOptions = {
  sources: string[];
  /** Where each list is downloaded from. */
  urls: Record<string, string>;
  refreshDays: number;
  /** Hours before a list that failed is asked for again. */
  retryHours: number;
  /** A download smaller than this share of the rows held is refused. */
  minRatio: number;
  timeoutSeconds: number;
  fetch?: typeof fetch;
  /** Refresh now, whatever the age of the list. */
  force?: boolean;
};

// 500 rows of 20 values stay far below the 65 535 parameters one statement may carry.
const batchSize = 500;
// Every column a list fills is replaced by the value just read (`excluded`): what disappeared
// from the list disappears here too. The identity of the row and its creation date stay.
const kept = new Set(["id", "createdAt", "source", "sourceKey"]);
const replaced = Object.fromEntries(Object.entries(getTableColumns(medicineCatalog)).filter(([key]) => !kept.has(key))
  .map(([key, column]) => [key, key === "updatedAt" ? sql`now()` : sql.raw(`excluded."${column.name}"`)]));

/** Opens a file of a list as lines, failing when the server refuses or takes too long. */
const download = (get: typeof fetch, timeoutSeconds: number) => async function* (url: string) {
  const response = await get(url, { signal: AbortSignal.timeout(timeoutSeconds * 1000) });
  if (!response.ok || !response.body) throw new Error(`${url} answered ${response.status}`);
  yield* lines(response.body);
};

/**
 * Replaces the rows of one list by a fresh download, in one transaction: a download that
 * fails, stops halfway or looks wrong leaves the list as it was.
 */
async function refresh(db: Db, name: string, options: CatalogOptions) {
  const source = sources[name], url = options.urls[name];
  if (!source || !url) throw new Error("unknown source");
  return db.transaction(async (tx) => {
    // Two refreshes of one list (the job and someone at a terminal) wait for each other.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`catalog:${name}`}))`);
    const mine = eq(medicineCatalog.source, name);
    const before = await tx.$count(medicineCatalog, or(mine, source.legacy));

    const write = async (batch: Map<string, CatalogRow>) => {
      if (batch.size) await tx.insert(medicineCatalog).values([...batch.values()].map((row) => ({ ...row, source: name })))
        .onConflictDoUpdate({ target: [medicineCatalog.source, medicineCatalog.sourceKey], set: replaced });
      batch.clear();
    };
    // One statement cannot write the same row twice: within a batch the last one read wins, as across batches.
    const batch = new Map<string, CatalogRow>();
    for await (const row of source.rows(download(options.fetch ?? fetch, options.timeoutSeconds), url)) {
      batch.set(row.sourceKey, row);
      if (batch.size >= batchSize) await write(batch);
    }
    await write(batch);

    // `now()` is the time this transaction started: every row just written carries it, and
    // the others are packs the list no longer has, or the copy from Supabase it replaces.
    const gone = await tx.delete(medicineCatalog).where(or(and(mine, lt(medicineCatalog.updatedAt, sql`now()`)), source.legacy));
    const rows = await tx.$count(medicineCatalog, mine);
    // A list cut short or in a new format would otherwise empty the catalog.
    if (!rows || rows < before * options.minRatio) throw new Error(`${rows} rows read where ${before} are held`);
    return { rows, removed: gone.rowCount ?? 0 };
  });
}

/**
 * Keeps the reference list of medicines up to date: each list is downloaded again once it is
 * `refreshDays` old. A list that fails keeps its rows and is tried again `retryHours` later.
 */
export async function refreshCatalog(db: Db, now: Date, options: CatalogOptions) {
  const report: Record<string, unknown> = {};
  const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000);
  for (const name of options.sources) {
    const [state] = await db.select().from(catalogSources).where(eq(catalogSources.source, name));
    const fresh = state?.refreshedAt && state.refreshedAt > hoursAgo(options.refreshDays * 24);
    if (!options.force && (fresh || (state && state.checkedAt > hoursAgo(options.retryHours)))) continue;
    const record = (values: { refreshedAt?: Date; rows?: number }) => db.insert(catalogSources).values({ source: name, checkedAt: now, ...values })
      .onConflictDoUpdate({ target: catalogSources.source, set: { checkedAt: now, ...values } });
    try {
      const done = await refresh(db, name, options);
      await record({ refreshedAt: now, rows: done.rows });
      report[name] = done;
    } catch (error) {
      // One list failing must not keep the next one from being read.
      await record({});
      report[name] = { failed: error instanceof Error ? error.message : String(error) };
    }
  }
  return report;
}

// `npm run catalog [be fr …]`: refreshes now the lists named, or all the configured ones.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [{ config }, { db, pool }] = await Promise.all([import("../config.js"), import("../db/client.js")]);
  const asked = process.argv.slice(2);
  const report = await refreshCatalog(db, new Date(), { ...config.catalog, sources: asked.length ? asked : config.catalog.sources, force: true });
  console.log(JSON.stringify(report));
  await pool.end();
  if (Object.values(report).some((result) => typeof result === "object" && result !== null && "failed" in result)) process.exitCode = 1;
}
