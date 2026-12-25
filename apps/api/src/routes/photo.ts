import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { zValidator } from "@hono/zod-validator";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { Env } from "../access.js";
import { user } from "../db/auth-schema.js";

// What the file really is, read from its first bytes: the declared type is not trusted.
const formats = [
  { extension: "jpg", type: "image/jpeg", matches: (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { extension: "png", type: "image/png", matches: (b: Buffer) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { extension: "webp", type: "image/webp", matches: (b: Buffer) => b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP" },
];
// `<owner id>.<random>.<extension>`: the owner is part of the name, so what is deleted
// never depends on a value the user can edit, and the random part keeps the URL unguessable.
const fileName = /^[0-9a-f-]{36}\.[0-9a-f-]{36}\.(jpg|png|webp)$/;
const prefix = "/api/public/avatars/";
/** Where the pictures are kept, under the directory of uploaded files. */
export const avatarsIn = (uploadDir: string) => join(uploadDir, "avatars");

/** Deletes every picture of a user except `keep`. */
export async function removeOthers(directory: string, userId: string, keep?: string) {
  const names = await readdir(directory).catch(() => [] as string[]);
  await Promise.all(names
    .filter((name) => name.startsWith(`${userId}.`) && fileName.test(name) && name !== keep)
    .map((name) => rm(join(directory, name), { force: true })));
}

// One change at a time per user: two simultaneous uploads would otherwise delete each other's file.
const pending = new Map<string, Promise<unknown>>();
function inTurn<T>(userId: string, work: () => Promise<T>): Promise<T> {
  const result = (pending.get(userId) ?? Promise.resolve()).then(work, work);
  const settled = result.catch(() => {}).finally(() => {
    if (pending.get(userId) === settled) pending.delete(userId);
  });
  pending.set(userId, settled);
  return result;
}

/**
 * Profile picture, stored on the server. The application crops and resizes before
 * sending; the server only checks the format and the size.
 */
export const photoRoutes = (directory: string, publicUrl: string) =>
  new Hono<Env>()
    .put("/", zValidator("json", z.object({ data: z.string().min(1).max(2_800_000).regex(/^[A-Za-z0-9+/]+={0,2}$/) })), async (c) => {
      const bytes = Buffer.from(c.req.valid("json").data, "base64");
      const format = formats.find((f) => f.matches(bytes));
      if (!format) throw new HTTPException(400, { message: "unsupported_image" });
      const userId = c.get("userId");
      const image = await inTurn(userId, async () => {
        const name = `${userId}.${randomUUID()}.${format.extension}`;
        await mkdir(directory, { recursive: true });
        await writeFile(join(directory, name), bytes, { mode: 0o640 });
        const url = `${publicUrl}${prefix}${name}`;
        await c.get("db").update(user).set({ image: url }).where(eq(user.id, userId));
        await removeOthers(directory, userId, name);
        return url;
      });
      return c.json({ image });
    })
    .delete("/", async (c) => {
      const userId = c.get("userId");
      await inTurn(userId, async () => {
        await c.get("db").update(user).set({ image: null }).where(eq(user.id, userId));
        await removeOthers(directory, userId);
      });
      return c.body(null, 204);
    });

/** Serves the pictures; other members of a calendar see them without being signed in to this origin. */
export const avatarRoutes = (directory: string) =>
  new Hono().get("/:file", async (c) => {
    const name = c.req.param("file");
    // The pattern admits no path separator: nothing outside the directory can be read.
    const format = fileName.test(name) ? formats.find((f) => name.endsWith(`.${f.extension}`)) : undefined;
    const bytes = format ? await readFile(join(directory, name)).catch(() => null) : null;
    if (!format || !bytes) throw new HTTPException(404, { message: "not_found" });
    return c.body(new Uint8Array(bytes), 200, {
      "Content-Type": format.type,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    });
  });

