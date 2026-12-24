function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

function list(name: string): string[] {
  return (process.env[name] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
}

// Sign-in with a provider is offered only when both of its variables are set.
const socialProviderIds = ["google", "github", "twitter", "facebook", "discord", "microsoft"] as const;
const socialProviders = Object.fromEntries(
  socialProviderIds.flatMap((id) => {
    const clientId = process.env[`${id.toUpperCase()}_CLIENT_ID`];
    const clientSecret = process.env[`${id.toUpperCase()}_CLIENT_SECRET`];
    return clientId && clientSecret ? [[id, { clientId, clientSecret }]] : [];
  }),
);

export const config = {
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: required("DATABASE_URL"),
  dbPoolMax: Number(process.env.DB_POOL_MAX ?? 10),
  authSecret: required("BETTER_AUTH_SECRET"),
  // Public URL of this API: OAuth callbacks and e-mail links are built from it.
  authUrl: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  // Web origins and app schemes allowed to call the API and receive redirects.
  trustedOrigins: list("TRUSTED_ORIGINS"),
  socialProviders,
  resendApiKey: process.env.RESEND_API_KEY,
  emailFrom: process.env.EMAIL_FROM ?? "MediTime <noreply@localhost>",
};
