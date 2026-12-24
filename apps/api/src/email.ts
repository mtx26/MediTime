import { config } from "./config.js";

export type Email = { to: string; subject: string; html: string };
export type SendEmail = (email: Email) => Promise<void>;

export const sendEmail: SendEmail = async (email) => {
  if (!config.resendApiKey) {
    // No provider configured (development): the link is still usable from the logs.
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
