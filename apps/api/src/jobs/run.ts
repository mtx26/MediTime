import { config } from "../config.js";
import { db, pool } from "../db/client.js";
import { sendEmail } from "../email.js";
import { sendPush } from "../push.js";
import { toLanguage } from "../texts.js";
import { refreshCatalog } from "./catalog.js";
import { sendReminders } from "./reminders.js";
import { decreaseDailyStock } from "./stock.js";
import { purgeSessions, purgeTrash } from "./trash.js";

/**
 * What runs without anyone asking, in its own container (`npm run jobs`). Every job can run
 * at any time and any number of times: each one works out by itself what is left to do, so
 * the same pass is simply repeated. Logs hold counts only, never names.
 */
const jobs: Record<string, (now: Date) => Promise<unknown>> = {
  "daily stock": (now) => decreaseDailyStock(db, now, config.jobs.timeZone),
  // After the stock of the day before has left: reminders tell the stock as it is.
  reminders: (now) => sendReminders(db, now, { timeZone: config.jobs.timeZone, language: toLanguage(config.jobs.language), webUrl: config.webUrl, sendEmail, sendPush }),
  "ended sessions": (now) => purgeSessions(db, now),
  trash: (now) => purgeTrash(db, now, config.jobs.trashRetentionDays),
  // Last: a download takes a while, and nothing above depends on it.
  catalog: (now) => refreshCatalog(db, now, config.catalog),
};

async function pass() {
  for (const [name, job] of Object.entries(jobs)) {
    try {
      console.log(`[jobs] ${name}: ${JSON.stringify(await job(new Date()))}`);
    } catch (error) {
      // One failing job must not keep the others from running; the next pass tries again.
      console.error(`[jobs] ${name} failed:`, error instanceof Error ? error.message : error);
    }
  }
}

let stopping = false;
const stop = () => { stopping = true; };
process.on("SIGTERM", stop);
process.on("SIGINT", stop);

console.log(`MediTime jobs: a pass every ${config.jobs.intervalSeconds} s`);
while (!stopping) {
  await pass();
  // Short sleeps: the container stops at once when asked to.
  for (let waited = 0; waited < config.jobs.intervalSeconds && !stopping; waited++) await new Promise((resolve) => setTimeout(resolve, 1000));
}
await pool.end();
