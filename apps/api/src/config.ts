function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

function list(name: string): string[] {
  return (process.env[name] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
}

// Sign-in with a provider is offered only when both of its variables are set.
const socialProviderIds = ["google", "microsoft", "facebook"] as const;
const socialProviders = Object.fromEntries(
  socialProviderIds.flatMap((id) => {
    const clientId = process.env[`${id.toUpperCase()}_CLIENT_ID`];
    const clientSecret = process.env[`${id.toUpperCase()}_CLIENT_SECRET`];
    return clientId && clientSecret ? [[id, { clientId, clientSecret }]] : [];
  }),
);

// Apple has no fixed secret: one is signed from a private key (the content of the .p8 file).
const { APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY, APPLE_BUNDLE_ID, APNS_KEY_ID, APNS_PRIVATE_KEY } = process.env;
const apple = APPLE_CLIENT_ID && APPLE_TEAM_ID && APPLE_KEY_ID && APPLE_PRIVATE_KEY
  // Environment files hold one line per variable: line breaks may be written `\n`.
  ? { clientId: APPLE_CLIENT_ID, teamId: APPLE_TEAM_ID, keyId: APPLE_KEY_ID, privateKey: APPLE_PRIVATE_KEY.replaceAll("\\n", "\n"), bundleId: APPLE_BUNDLE_ID }
  : null;

export const config = {
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: required("DATABASE_URL"),
  dbPoolMax: Number(process.env.DB_POOL_MAX ?? 10),
  // Read when the API starts, not when this file loads: the scheduled jobs run without it.
  get authSecret() { return required("BETTER_AUTH_SECRET"); },
  // Public URL of this API: OAuth callbacks and e-mail links are built from it.
  authUrl: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  // Web origins and app schemes allowed to call the API and receive redirects.
  trustedOrigins: list("TRUSTED_ORIGINS"),
  // Address of the web client, for the links sent to people.
  webUrl: process.env.WEB_URL || list("TRUSTED_ORIGINS").find((origin) => origin.startsWith("http")) || "http://localhost:5173",
  // Each invitation sends an e-mail to an address the person chose.
  invitationsPerHour: Number(process.env.INVITATIONS_PER_HOUR ?? 20),
  // Sign-in, confirmation and reset e-mails one address may receive per hour, whoever asks.
  authEmailsPerHour: Number(process.env.AUTH_EMAILS_PER_HOUR ?? 10),
  // Passwords that may be tried on one address per hour, wherever they come from.
  passwordAttemptsPerHour: Number(process.env.PASSWORD_ATTEMPTS_PER_HOUR ?? 30),
  socialProviders,
  apple,
  // Directory holding the files users upload (profile pictures); a volume in production.
  uploadDir: process.env.UPLOAD_DIR ?? "./data/uploads",
  // Prescription analysis. Without a key the feature answers "not configured".
  anthropicApiKey: process.env.ANTHROPIC_API_KEY,
  anthropicModel: process.env.ANTHROPIC_MODEL ?? "claude-opus-5-6",
  // Analyses one account may run per hour: each one is billed.
  aiAnalysesPerHour: Number(process.env.AI_ANALYSES_PER_HOUR ?? 20),
  // And in 24 hours: well under the ceiling of all the accounts, which one alone must not reach.
  aiAnalysesPerAccountPerDay: Number(process.env.AI_ANALYSES_PER_ACCOUNT_PER_DAY ?? 20),
  // Analyses all the accounts together may run in 24 hours: the ceiling of the bill.
  aiAnalysesPerDay: Number(process.env.AI_ANALYSES_PER_DAY ?? 100),
  // Requests one account may send per minute, far above what the clients do.
  requestsPerMinute: Number(process.env.REQUESTS_PER_MINUTE ?? 300),
  // Headers read, in order, to find the client address for rate limiting. Use the one
  // your reverse proxy overwrites (`cf-connecting-ip` behind Cloudflare).
  clientIpHeaders: list("CLIENT_IP_HEADERS").length ? list("CLIENT_IP_HEADERS") : ["x-forwarded-for"],
  // Oldest version of the mobile application still allowed (`1.4.0`): older ones ask to be
  // updated, from these store pages. Nothing is asked while the version is empty.
  mobile: {
    minimumVersion: process.env.MOBILE_MINIMUM_VERSION || null,
    iosUrl: process.env.MOBILE_IOS_URL || null,
    androidUrl: process.env.MOBILE_ANDROID_URL || null,
  },
  jobs: {
    // Seconds between two passes of the scheduled jobs.
    intervalSeconds: Number(process.env.JOBS_INTERVAL_SECONDS ?? 300),
    // The same for what is to be taken now, which waits for no one.
    intakesIntervalSeconds: Number(process.env.INTAKES_INTERVAL_SECONDS ?? 60),
    // Where a day starts and ends for an account that has not told its own time zone yet.
    timeZone: process.env.DEFAULT_TIME_ZONE || "UTC",
    // Days a deleted calendar or medicine can still be restored. The clients say 30.
    trashRetentionDays: Number(process.env.TRASH_RETENTION_DAYS ?? 30),
    // Language of the reminders for an account that has not used a client of this version yet.
    language: process.env.DEFAULT_LANGUAGE || "en",
  },
  // The reference list of medicines, read again from public national lists by the scheduled jobs.
  catalog: {
    // Lists to read (`be`, `fr`, `ch`, `it`), the first ones first in a search. Set but empty: the catalog is left as it is.
    // Italy is left to those who want it: its boxes cannot be found by a scan.
    sources: process.env.CATALOG_SOURCES === undefined ? ["be", "fr", "ch"] : list("CATALOG_SOURCES"),
    refreshDays: Number(process.env.CATALOG_REFRESH_DAYS ?? 7),
    // A list that failed is not downloaded again at every pass: the files are large and public.
    retryHours: Number(process.env.CATALOG_RETRY_HOURS ?? 6),
    // A download holding less than this share of the rows already there is taken for a broken one.
    minRatio: Number(process.env.CATALOG_MIN_RATIO ?? 0.5),
    timeoutSeconds: Number(process.env.CATALOG_TIMEOUT_SECONDS ?? 600),
    urls: {
      // The packs of the medicines for human use, as one CSV file.
      be: process.env.CATALOG_BE_URL || "https://basededonneesdesmedicaments.be/download/human/packs",
      // The directory holding `CIS_bdpm.txt`, `CIS_CIP_bdpm.txt` and `CIS_COMPO_bdpm.txt`.
      fr: process.env.CATALOG_FR_URL || "https://base-donnees-publique.medicaments.gouv.fr/download/file",
      // The zip of the medicines authorised by Swissmedic.
      ch: process.env.CATALOG_CH_URL || "https://ogd.swissmedic.cloud/ogd-arzneimittel/Daten/OGD.zip",
      // The packs authorised by the AIFA, as one CSV file.
      it: process.env.CATALOG_IT_URL || "https://drive.aifa.gov.it/farmaci/confezioni.csv",
    } as Record<string, string>,
  },
  // Optional: shows on iPhones what to take, at its hour. Expo cannot: this key speaks to Apple itself.
  apns: APNS_KEY_ID && APNS_PRIVATE_KEY && APPLE_TEAM_ID && APPLE_BUNDLE_ID
    ? { host: process.env.APNS_HOST || "https://api.push.apple.com", keyId: APNS_KEY_ID, teamId: APPLE_TEAM_ID, bundleId: APPLE_BUNDLE_ID, privateKey: APNS_PRIVATE_KEY.replaceAll("\\n", "\n") }
    : null,
  // Optional: set when the Expo project asks for it (enhanced push security).
  expoAccessToken: process.env.EXPO_ACCESS_TOKEN,
  resendApiKey: process.env.RESEND_API_KEY,
  // Development only: print e-mails instead of sending them. They carry sign-in links.
  emailLog: process.env.EMAIL_LOG === "true",
  emailFrom: process.env.EMAIL_FROM ?? "MediTime <noreply@localhost>",
};
