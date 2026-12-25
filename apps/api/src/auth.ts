import { expo } from "@better-auth/expo";
import bcrypt from "bcryptjs";
import { and, eq, inArray } from "drizzle-orm";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { magicLink } from "better-auth/plugins";
import { config } from "./config.js";
import * as authSchema from "./db/auth-schema.js";
import type { Db } from "./db/client.js";
import { appleClientSecret } from "./apple.js";
import { appReturn } from "./app-return.js";
import { calendarMembers, calendars } from "./db/schema.js";
import { avatarsIn, removeOthers } from "./routes/photo.js";
import { preferredLanguage } from "./texts.js";
import { linkEmail, sendEmail as defaultSendEmail, type SendEmail } from "./email.js";

/** Adding or removing a way to sign in asks for a sign-in this recent, in seconds. */
const freshAge = 15 * 60;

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
    account: {
      accountLinking: {
        allowDifferentEmails: true,
        // Nobody is locked out: a link by e-mail always opens the account.
        allowUnlinkingAll: true,
      },
    },
    user: {
      deleteUser: {
        enabled: true,
        // The address is confirmed first; the link of the e-mail leads to the page that deletes
        // (`/delete-user/return`), not to the library's callback, which deletes when opened.
        sendDeleteAccountVerification: ({ user, url }) => sendEmail(linkEmail(user.email, "delete", url.replace("/delete-user/callback?", "/delete-user/return?"))),
        // Everything else of the account goes with its row. Calendars have no owner column:
        // those the person owns would stay, shared with people who could no longer manage them.
        beforeDelete: async ({ id }) => {
          const owned = db.select({ id: calendarMembers.calendarId }).from(calendarMembers).where(and(eq(calendarMembers.userId, id), eq(calendarMembers.role, "owner")));
          await db.delete(calendars).where(inArray(calendars.id, owned));
        },
        afterDelete: ({ id }) => removeOthers(avatarsIn(config.uploadDir), id),
      },
    },
    session: { freshAge },
    hooks: {
      // The library checks this before removing a provider, not before adding one: whoever finds
      // a session left open could link their own account and come back at any time.
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/link-social") return;
        const session = await getSessionFromCtx(ctx);
        if (session && Date.now() - new Date(session.session.createdAt).getTime() >= freshAge * 1000) {
          throw new APIError("FORBIDDEN", { code: "SESSION_NOT_FRESH", message: "Session is not fresh" });
        }
      }),
    },
    databaseHooks: {
      account: {
        create: {
          // A new way into the account: its owner is told, in case it was not them.
          after: async ({ userId, providerId }, ctx) => {
            if (providerId === "credential") return;
            const [owner] = await db.select().from(authSchema.user).where(eq(authSchema.user.id, userId));
            // An account opened with this provider a moment ago: nothing new to tell.
            if (!owner || Date.now() - owner.createdAt.getTime() < 60_000) return;
            const language = preferredLanguage(ctx?.headers?.get("accept-language"));
            const provider = providerId[0].toUpperCase() + providerId.slice(1);
            // The account is already linked: a failing e-mail must not break the sign-in.
            await sendEmail(linkEmail(owner.email, "linked", `${config.webUrl}/${language}/settings/security`, { provider }))
              .catch((error: unknown) => console.error("Linked account e-mail not sent:", error));
          },
        },
      },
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
      // and hands the session back through its deep link, where `appReturn` replaces it.
      expo(),
      appReturn(),
      magicLink({
        sendMagicLink: ({ email, url }) => sendEmail(linkEmail(email, "sign_in", url)),
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
