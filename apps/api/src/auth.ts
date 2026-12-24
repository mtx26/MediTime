import { expo } from "@better-auth/expo";
import bcrypt from "bcryptjs";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { magicLink } from "better-auth/plugins";
import { config } from "./config.js";
import * as authSchema from "./db/auth-schema.js";
import type { Db } from "./db/client.js";
import { appleClientSecret } from "./apple.js";
import { linkEmail, sendEmail as defaultSendEmail, type SendEmail } from "./email.js";

/** Names are shown to the other members of a calendar, on one line. */
const cleanName = (name: string) => name.replace(/[\x00-\x1f\x7f]+/g, " ").trim().slice(0, 100);

export function createAuth(db: Db, sendEmail: SendEmail = defaultSendEmail) {
  return betterAuth({
    secret: config.authSecret,
    baseURL: config.authUrl,
    // Apple posts its answer from its own site.
    trustedOrigins: [...config.trustedOrigins, ...(config.apple ? ["https://appleid.apple.com"] : [])],
    database: drizzleAdapter(db, { provider: "pg", schema: authSchema }),
    // Existing ids are UUIDs and every table of the application references them.
    advanced: {
      database: { generateId: "uuid" },
      ipAddress: { ipAddressHeaders: config.clientIpHeaders },
      // Already the default, except under test, where refusals would go unchecked.
      disableOriginCheck: false,
    },
    // Explicit rather than left to NODE_ENV; the test suite signs in faster than any user.
    rateLimit: { enabled: process.env.NODE_ENV !== "test" },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      // A reset usually follows a suspected compromise: sessions opened before it must not survive.
      revokeSessionsOnPasswordReset: true,
      // bcrypt, not the default scrypt: accounts migrated from Supabase keep their password.
      password: {
        hash: (password) => bcrypt.hash(password, 10),
        verify: ({ hash, password }) => bcrypt.compare(password, hash),
      },
      sendResetPassword: ({ user, url }) => sendEmail(linkEmail(user.email, "reset", url)),
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: ({ user, url }) => sendEmail(linkEmail(user.email, "confirm", url)),
    },
    socialProviders: {
      ...config.socialProviders,
      ...(config.apple && {
        apple: async () => ({ clientId: config.apple!.clientId, clientSecret: await appleClientSecret(config.apple!), appBundleIdentifier: config.apple!.bundleId }),
      }),
    },
    // Someone signed in may add a provider that knows them by another address: with Apple,
    // it is often a hidden one. Signing in still matches accounts by confirmed address only.
    account: { accountLinking: { allowDifferentEmails: true } },
    databaseHooks: {
      user: {
        create: {
          // A picture only ever comes from the photo route, which stores the file here: an
          // arbitrary address (given at sign-up or by a provider) would be fetched by the
          // other members' devices each time they open a shared calendar.
          before: async (data) => ({ data: { ...data, name: cleanName(data.name), image: null } }),
        },
        update: {
          before: async (data) => ({ data: { ...data, ...(typeof data.name === "string" && { name: cleanName(data.name) }) } }),
        },
      },
    },
    plugins: [
      // The mobile app has no browser origin or cookie jar: this reads its own origin header
      // and hands the session back through its deep link.
      expo(),
      magicLink({
        sendMagicLink: ({ email, url }) => sendEmail(linkEmail(email, "sign_in", url)),
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
