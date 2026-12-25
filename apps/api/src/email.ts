import { config } from "./config.js";
import { type Language, languageOf, textsIn } from "./texts.js";

export type Email = { to: string; subject: string; html: string };
export type SendEmail = (email: Email) => Promise<void>;

export const sendEmail: SendEmail = async (email) => {
  if (!config.resendApiKey) {
    // E-mails carry sign-in and reset links: they reach the logs only when asked for.
    if (!config.emailLog) throw new Error("No e-mail provider configured (RESEND_API_KEY)");
    console.log(`[email not sent] to=${email.to} subject=${email.subject}\n${email.html}`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: config.emailFrom, ...email }),
  });
  if (!res.ok) throw new Error(`Resend answered ${res.status}: ${await res.text()}`);
};

const escapeHtml = (text: string) => text.replaceAll("&", "&amp;").replace(/[<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A reminder: what the notification says, and the page it opens. */
export function reminderEmail(to: string, language: Language, { title, body }: { title: string; body: string }, url: string): Email {
  const text = textsIn(language);
  return {
    to,
    subject: title.replace(/\s+/g, " "),
    // Names of calendars and medicines are written by people: everything is escaped.
    html: `<p>${escapeHtml(body)}</p><p><a href="${escapeHtml(url)}">${escapeHtml(text("reminder_button"))}</a></p><p>${escapeHtml(text("reminder_why"))}</p>`,
  };
}

/** An e-mail with one link, written in the language of the page that link opens. */
export function linkEmail(to: string, kind: "sign_in" | "reset" | "confirm" | "invitation" | "linked" | "delete", url: string, values: Record<string, string> = {}): Email {
  const text = textsIn(languageOf(url));
  const href = escapeHtml(url);
  return {
    to,
    subject: text(`${kind}_subject`, values).replace(/\s+/g, " "),
    // The whole text is escaped: names in it were written by someone else.
    html: `<p>${escapeHtml(text(`${kind}_text`, values))}</p><p><a href="${href}">${escapeHtml(text(`${kind}_button`))}</a></p><p>${escapeHtml(text(kind === "linked" || kind === "delete" ? `${kind}_not_you` : "ignore"))}</p>`,
  };
}
