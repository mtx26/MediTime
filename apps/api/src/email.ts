import { config } from "./config.js";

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
