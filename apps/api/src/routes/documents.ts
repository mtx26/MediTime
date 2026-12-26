import Anthropic from "@anthropic-ai/sdk";
import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { Env } from "../access.js";
import { AnalysisFailed, analyzePrescription, type PrescriptionClient } from "../ai/prescription.js";
import { limiter } from "../limiter.js";

// The API accepts about 5 MB per image; base64 adds a third.
const maxBase64Length = 7_000_000;
const body = z.object({
  mediaType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"]),
  data: z.string().min(1).max(maxBase64Length).regex(/^[A-Za-z0-9+/]+={0,2}$/),
});

const dayOrNull = (text: string | null) => (text && z.iso.date().safeParse(text).success ? text : null);

/**
 * Reads a prescription and proposes medicines. Nothing is saved: the person reviews the
 * proposal, then creates the medicines through the usual routes.
 */
export const documentRoutes = (ai: { client: PrescriptionClient | null; model: string; perHour: number; perAccountPerDay: number; perDay: number }) => {
  const day = 24 * 3_600_000;
  const allow = limiter(ai.perHour), allowToday = limiter(ai.perAccountPerDay, day), allowAll = limiter(ai.perDay, day);
  return new Hono<Env>().post("/analyze", zValidator("json", body), async (c) => {
    if (!ai.client) throw new HTTPException(503, { message: "ai_not_configured" });
    // Each analysis is billed: one account cannot run them without bound.
    if (!allow(c.get("userId"))) throw new HTTPException(429, { message: "too_many_analyses" });
    // Far under the common ceiling below: one account must not use it up for everyone.
    if (!allowToday(c.get("userId"))) throw new HTTPException(429, { message: "analyses_paused" });
    // Accounts are free to create: only a bound on all of them together bounds the bill.
    if (!allowAll("all")) {
      console.error(`Prescription analyses stopped: ${ai.perDay} in 24 hours (AI_ANALYSES_PER_DAY)`);
      throw new HTTPException(429, { message: "analyses_paused" });
    }
    try {
      const { medicines } = await analyzePrescription(ai.client, ai.model, c.req.valid("json"), new Date().toISOString().slice(0, 10));
      // The model's reading is a proposal; values the medicine routes would refuse are dropped here.
      return c.json({
        medicines: medicines.map((m) => ({
          name: m.name.replace(/[\x00-\x1f\x7f]/g, " ").trim().slice(0, 200),
          form: m.form,
          doseMg: m.doseMg && m.doseMg > 0 && m.doseMg <= 100_000 ? Math.round(m.doseMg * 1000) / 1000 : null,
          schedules: m.schedules
            .filter((s) => s.tabletCount > 0 && s.tabletCount <= 9999)
            .map((s) => ({
              timeOfDay: s.timeOfDay,
              intervalDays: Number.isInteger(s.intervalDays) && s.intervalDays >= 1 && s.intervalDays <= 365 ? s.intervalDays : 1,
              tabletCount: Math.round(s.tabletCount * 100) / 100,
              startDate: dayOrNull(s.startDate),
              endDate: dayOrNull(s.endDate),
            }))
            // Two dates in the wrong order: neither can be trusted.
            .map((s) => (s.startDate && s.endDate && s.endDate < s.startDate ? { ...s, startDate: null, endDate: null } : s))
            .slice(0, 20),
        })).filter((m) => m.name.length > 0),
      });
    } catch (error) {
      // Refused before anything was read, so not billed: the common ceiling only counts what is.
      if (error instanceof Anthropic.RateLimitError || error instanceof Anthropic.BadRequestError) allowAll.release("all");
      if (error instanceof AnalysisFailed) throw new HTTPException(422, { message: "analysis_failed" });
      if (error instanceof Anthropic.RateLimitError) throw new HTTPException(503, { message: "ai_busy" });
      if (error instanceof Anthropic.BadRequestError) throw new HTTPException(422, { message: "document_unreadable" });
      throw error;
    }
  });
};
