import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint, createAuthMiddleware, originCheck } from "better-auth/api";
import * as z from "zod";

/** What would open the account, in an address that returns to the application. */
const secrets = ["cookie", "token"];
const identifier = (code: string) => `app-return:${code}`;

/**
 * Any application of a phone can declare the scheme `meditime://` and receive its addresses.
 * So they never carry a session or a reset token, as the Expo plugin and the library would
 * have it: only a code, used once, that is worth nothing without the secret kept by the phone
 * that started (`challenge` is its SHA-256, as in PKCE). Comes after `expo()` in the plugins.
 */
export const appReturn = () => ({
  id: "app-return",
  hooks: {
    after: [{
      matcher: () => true,
      handler: createAuthMiddleware(async (ctx) => {
        const location = ctx.context.responseHeaders?.get("location");
        if (!location || !URL.canParse(location)) return;
        const url = new URL(location);
        if (url.protocol === "http:" || url.protocol === "https:") return;
        const held = [...url.searchParams].filter(([name]) => secrets.includes(name));
        if (held.length === 0) return;
        for (const name of secrets) url.searchParams.delete(name);
        const challenge = url.searchParams.get("challenge");
        url.searchParams.delete("challenge");
        url.searchParams.delete("lang");
        if (challenge && /^[0-9a-f]{64}$/.test(challenge)) {
          const code = randomBytes(32).toString("hex");
          await ctx.context.internalAdapter.createVerificationValue({
            identifier: identifier(code),
            value: JSON.stringify({ challenge, held: Object.fromEntries(held) }),
            expiresAt: new Date(Date.now() + 5 * 60_000),
          });
          url.searchParams.set("code", code);
        } else url.searchParams.set("error", "CHALLENGE_REQUIRED");
        ctx.setHeader("location", url.href);
      }),
    }],
  },
  endpoints: {
    /**
     * Where the e-mail that confirms the deletion of an account leads: back to the client that
     * asked, with the token. Opening it deletes nothing, since mail scanners open links too:
     * the person confirms there, signed in.
     */
    deleteUserReturn: createAuthEndpoint("/delete-user/return", {
      method: "GET",
      query: z.object({ token: z.string().max(100), callbackURL: z.string().max(2000) }),
      use: [originCheck((ctx) => (ctx.query as { callbackURL: string }).callbackURL)],
    }, async (ctx) => {
      const to = new URL(ctx.query.callbackURL);
      to.searchParams.set("token", ctx.query.token);
      throw ctx.redirect(to.href);
    }),
    appReturn: createAuthEndpoint("/app-return", {
      method: "POST",
      body: z.object({ code: z.string().max(100), verifier: z.string().max(200) }),
    }, async (ctx) => {
      const stored = await ctx.context.internalAdapter.consumeVerificationValue(identifier(ctx.body.code));
      if (stored && stored.expiresAt > new Date()) {
        const { challenge, held } = JSON.parse(stored.value) as { challenge: string; held: { cookie?: string; token?: string } };
        const given = createHash("sha256").update(ctx.body.verifier, "utf8").digest();
        if (timingSafeEqual(given, Buffer.from(challenge, "hex"))) return ctx.json(held);
      }
      throw new APIError("BAD_REQUEST", { code: "INVALID_CODE", message: "Invalid code" });
    }),
  },
}) satisfies BetterAuthPlugin;
