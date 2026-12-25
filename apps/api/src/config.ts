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
const { APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY, APPLE_BUNDLE_ID } = process.env;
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
  socialProviders,
  apple,
  // Directory holding the files users upload (profile pictures); a volume in production.
  uploadDir: process.env.UPLOAD_DIR ?? "./data/uploads",
  // Prescription analysis. Without a key the feature answers "not configured".
  anthropicApiKey: process.env.ANTHROPIC_API_KEY,
  anthropicModel: process.env.ANTHROPIC_MODEL ?? "claude-opus-5-6",
  // Analyses one account may run per hour: each one is billed.
  aiAnalysesPerHour: Number(process.env.AI_ANALYSES_PER_HOUR ?? 20),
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
    // Where a day starts and ends for an account that has not told its own time zone yet.
    timeZone: process.env.DEFAULT_TIME_ZONE || "UTC",
    // Days a deleted calendar or medicine can still be restored. The clients say 30.
    trashRetentionDays: Number(process.env.TRASH_RETENTION_DAYS ?? 30),
    // Language of the reminders for an account that has not used a client of this version yet.
    language: process.env.DEFAULT_LANGUAGE || "en",
  },
  // Optional: set when the Expo project asks for it (enhanced push security).
  expoAccessToken: process.env.EXPO_ACCESS_TOKEN,
  resendApiKey: process.env.RESEND_API_KEY,
  // Development only: print e-mails instead of sending them. They carry sign-in links.
  emailLog: process.env.EMAIL_LOG === "true",
  emailFrom: process.env.EMAIL_FROM ?? "MediTime <noreply@localhost>",
};
