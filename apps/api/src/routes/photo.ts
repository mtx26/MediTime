import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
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
const fileName = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;
const prefix = "/api/public/avatars/";

/** Removes the stored file behind a picture URL, if it is one of ours. */
async function removeStored(directory: string, image: string | null) {
  const name = image?.includes(prefix) ? image.slice(image.lastIndexOf("/") + 1) : null;
  if (name && fileName.test(name)) await rm(join(directory, name), { force: true });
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
      const db = c.get("db");
      const [current] = await db.select({ image: user.image }).from(user).where(eq(user.id, c.get("userId")));
      // A random name: the URL cannot be guessed, and a new picture is never served from an old cache entry.
      const name = `${randomUUID()}.${format.extension}`;
      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, name), bytes, { mode: 0o640 });
      const image = `${publicUrl}${prefix}${name}`;
      await db.update(user).set({ image }).where(eq(user.id, c.get("userId")));
      await removeStored(directory, current.image);
      return c.json({ image });
    })
    .delete("/", async (c) => {
      const db = c.get("db");
      const [current] = await db.select({ image: user.image }).from(user).where(eq(user.id, c.get("userId")));
      await db.update(user).set({ image: null }).where(eq(user.id, c.get("userId")));
      await removeStored(directory, current.image);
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

