import { expo } from "@better-auth/expo";
import bcrypt from "bcryptjs";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { magicLink } from "better-auth/plugins";
import { config } from "./config.js";
import * as authSchema from "./db/auth-schema.js";
import type { Db } from "./db/client.js";
import { sendEmail as defaultSendEmail, type SendEmail } from "./email.js";

const link = (text: string, url: string) => `<p>${text}</p><p><a href="${url}">${url}</a></p>`;

export function createAuth(db: Db, sendEmail: SendEmail = defaultSendEmail) {
  return betterAuth({
    secret: config.authSecret,
    baseURL: config.authUrl,
    trustedOrigins: config.trustedOrigins,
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
      sendResetPassword: ({ user, url }) =>
        sendEmail({ to: user.email, subject: "Reset your MediTime password", html: link("Choose a new password:", url) }),
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: ({ user, url }) =>
        sendEmail({ to: user.email, subject: "Confirm your MediTime e-mail address", html: link("Confirm your address:", url) }),
    },
    socialProviders: config.socialProviders,
    databaseHooks: {
      user: {
        create: {
          // A picture only ever comes from the photo route, which stores the file here: an
          // arbitrary address (given at sign-up or by a provider) would be fetched by the
          // other members' devices each time they open a shared calendar.
          before: async (data) => ({ data: { ...data, image: null } }),
        },
      },
    },
    plugins: [
      // The mobile app has no browser origin or cookie jar: this reads its own origin header
      // and hands the session back through its deep link.
      expo(),
      magicLink({
        sendMagicLink: ({ email, url }) =>
          sendEmail({ to: email, subject: "Your MediTime sign-in link", html: link("Sign in:", url) }),
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
