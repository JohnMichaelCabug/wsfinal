import { loadEnvFile } from "node:process";
import nodemailer from "nodemailer";

/**
 * Quick SMTP check that does not touch Supabase or n8n.
 *
 *   npm run email:test -- you@example.com
 *
 * Reads the same SMTP_* variables as lib/email.ts. If SMTP_HOST is missing,
 * it explains what to add to .env.local instead of silently using the test
 * inbox, so this command always proves real delivery.
 */

try {
  loadEnvFile(".env.local");
} catch {
  // .env.local is optional; the variables may come from the shell.
}

const to = process.argv[2] || process.env.SMTP_USER;

if (!to) {
  console.error("Usage: npm run email:test -- you@example.com");
  process.exit(1);
}

const host = process.env.SMTP_HOST?.trim();
const user = process.env.SMTP_USER?.trim();
const pass = process.env.SMTP_PASS?.trim();

if (!host) {
  console.error(
    "SMTP_HOST is not set. Add the SMTP_* variables to .env.local first (see README section 2).",
  );
  process.exit(1);
}

const secure = /^(1|true|yes|on)$/i.test(process.env.SMTP_SECURE || "");
const port = Number(process.env.SMTP_PORT || (secure ? 465 : 587));
const from =
  process.env.SMTP_FROM?.trim() ||
  (user ? `"NEXUS Event OS" <${user}>` : `"NEXUS Event OS" <no-reply@nexus.local>`);

const transporter = nodemailer.createTransport({
  host,
  port,
  secure,
  ...(user && pass ? { auth: { user, pass } } : {}),
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 15_000,
});

try {
  const info = await transporter.sendMail({
    from,
    to,
    subject: "NEXUS SMTP check",
    text: "SMTP is configured correctly. Registration confirmations will be delivered to participants.",
    html: '<p style="font-family:Arial,sans-serif">SMTP is configured correctly. Registration confirmations will be delivered to participants.</p>',
  });

  console.log("SMTP accepted the message.");
  console.log("To:", to);
  console.log("Message ID:", info.messageId);
  console.log("Accepted:", info.accepted);
} catch (error) {
  console.error("SMTP delivery failed:");
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
