// Sends email through whichever provider is configured. Server-only. Never throws:
// a failed email must not undo a paid order.
//
// Gmail (works today, no domain needed): GMAIL_USER + GMAIL_APP_PASSWORD.
// Resend (once you own a domain):        RESEND_API_KEY + MAIL_FROM, e.g. "PoloCustom <pedidos@polocustom.pe>".
// OWNER_EMAIL receives new-order alerts (defaults to GMAIL_USER).
import nodemailer, { type Transporter } from "nodemailer";

export type Mail = { to: string; subject: string; html: string; text: string; replyTo?: string };

export const ownerEmail = () => process.env.OWNER_EMAIL || process.env.GMAIL_USER || "";

export const mailConfigured = () => !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM) || !!(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);

let gmail: Transporter | null = null;

export async function sendMail(m: Mail): Promise<boolean> {
  try {
    if (process.env.RESEND_API_KEY && process.env.MAIL_FROM) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: process.env.MAIL_FROM, to: [m.to], subject: m.subject, html: m.html, text: m.text, reply_to: m.replyTo }),
      });
      if (!res.ok) throw new Error(`Resend ${res.status} ${await res.text()}`);
      return true;
    }
    if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
      gmail ??= nodemailer.createTransport({ service: "gmail", auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } });
      await gmail.sendMail({ from: `PoloCustom <${process.env.GMAIL_USER}>`, to: m.to, subject: m.subject, html: m.html, text: m.text, replyTo: m.replyTo });
      return true;
    }
    console.info(`[mail] not configured, skipped "${m.subject}"`);
    return false;
  } catch (err) {
    console.error(`[mail] couldn't send "${m.subject}"`, err);
    return false;
  }
}
