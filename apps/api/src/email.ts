import { config } from "./config.js";
import { type Language, languageOf, textsIn } from "./texts.js";

export type Email = { to: string; subject: string; html: string; text: string };
export type SendEmail = (email: Email) => Promise<void>;

export const sendEmail: SendEmail = async (email) => {
  if (!config.resendApiKey) {
    // E-mails carry sign-in and reset links: they reach the logs only when asked for.
    if (!config.emailLog) throw new Error("No e-mail provider configured (RESEND_API_KEY)");
    console.log(`[email not sent] to=${email.to} subject=${email.subject}\n${email.text}`);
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

type Message = { text: string; button: string; url: string; note: string };

/**
 * The one layout of every e-mail, and its plain-text twin. Mail clients keep little CSS:
 * tables and inline styles hold everywhere, the `<style>` block only adds the dark colours
 * for those that read it. Every text is escaped here: names in them were written by people.
 */
function layout(language: Language, { text, button, url, note }: Message): Pick<Email, "html" | "text"> {
  const fallback = textsIn(language)("link_fallback");
  const href = escapeHtml(url);
  const font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const paragraphs = text.split("\n").filter(Boolean).map((line) => `<p style="margin:0 0 16px">${escapeHtml(line)}</p>`).join("");
  return {
    text: `${text}\n\n${button}:\n${url}\n\n${note}\n\nMediTime`,
    html: `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<style>
@media (prefers-color-scheme: dark) {
  .page { background: #0d1117 !important; }
  .card { background: #161b22 !important; border-color: #30363d !important; }
  .text, .brand { color: #e6edf3 !important; }
  .muted { color: #9da7b3 !important; }
  .rule { border-color: #30363d !important; }
  .link { color: #58a6ff !important; }
}
</style>
</head>
<body class="page" style="margin:0;padding:0;background:#f4f6fa">
<table role="presentation" class="page" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6fa">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px">
<tr><td style="padding:0 4px 16px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding-right:10px"><img src="${escapeHtml(config.webUrl)}/icons/icon-192.png" width="32" height="32" alt="" style="display:block;border:0;border-radius:8px"></td>
<td class="brand" style="${font};font-size:18px;font-weight:600;color:#0f172a">MediTime</td>
</tr></table>
</td></tr>
<tr><td class="card" style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:28px 24px">
<div class="text" style="${font};font-size:16px;line-height:24px;color:#0f172a">${paragraphs}</div>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr>
<td style="background:#0a6cff;border-radius:10px"><a href="${href}" style="display:inline-block;padding:13px 22px;${font};font-size:16px;font-weight:600;color:#ffffff;text-decoration:none">${escapeHtml(button)}</a></td>
</tr></table>
<div class="muted rule" style="${font};font-size:13px;line-height:19px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:16px">
<p style="margin:0 0 6px">${escapeHtml(fallback)}</p>
<p style="margin:0;word-break:break-all"><a class="link" href="${href}" style="color:#0a6cff">${href}</a></p>
</div>
</td></tr>
<tr><td class="muted" style="padding:16px 4px 0;${font};font-size:13px;line-height:19px;color:#64748b">${escapeHtml(note)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`,
  };
}

/** A reminder: what the notification says, and the page it opens. */
export function reminderEmail(to: string, language: Language, { title, body }: { title: string; body: string }, url: string): Email {
  const text = textsIn(language);
  return {
    to,
    subject: title.replace(/\s+/g, " "),
    ...layout(language, { text: body, button: text("reminder_button"), url, note: text("reminder_why") }),
  };
}

/** An e-mail with one link, written in the language of the page that link opens. */
export function linkEmail(to: string, kind: "sign_in" | "reset" | "confirm" | "invitation" | "linked" | "delete", url: string, values: Record<string, string> = {}): Email {
  const language = languageOf(url);
  const text = textsIn(language);
  return {
    to,
    subject: text(`${kind}_subject`, values).replace(/\s+/g, " "),
    ...layout(language, {
      text: text(`${kind}_text`, values),
      button: text(`${kind}_button`),
      url,
      note: text(kind === "linked" || kind === "delete" ? `${kind}_not_you` : "ignore"),
    }),
  };
}
