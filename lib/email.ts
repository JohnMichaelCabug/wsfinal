import nodemailer, { type Transporter } from "nodemailer";

/**
 * Server-only SMTP delivery for registration passes.
 *
 * Configure a real relay in .env.local:
 *   SMTP_HOST=smtp.gmail.com
 *   SMTP_PORT=465
 *   SMTP_SECURE=true
 *   SMTP_USER=you@gmail.com
 *   SMTP_PASS=your-16-character-app-password
 *   SMTP_FROM="NEXUS Event OS <you@gmail.com>"
 *
 * With no SMTP_HOST, the module falls back to a free Ethereal test inbox.
 * The message is still sent over real SMTP, but it is captured for preview
 * instead of delivered to the participant's inbox. The preview URL is
 * returned so the UI can show it.
 */

export type SendPassEmailInput = {
  to: string;
  participantName: string;
  participantEmail?: string;
  eventTitle: string;
  eventDate?: string;
  eventLocation?: string;
  passCode: string;
  status?: string;
  registrationId?: string;
  checkinUrl?: string;
};

export type SendPassEmailResult = {
  status: "sent" | "test";
  note: string;
  messageId?: string;
  previewUrl?: string;
  accepted?: string[];
};

type MailMode = "smtp" | "test";

type MailConfig = {
  mode: MailMode;
  transporter: Transporter;
  from: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let testAccountPromise: Promise<{
  user: string;
  pass: string;
  smtp: { host: string; port: number; secure: boolean };
}> | null = null;

function escapeHtml(value: unknown): string {
  return String(value == null ? "" : value).replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character] ?? character,
  );
}

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === "") return fallback;
  return /^(1|true|yes|on)$/i.test(value.trim());
}

function formatDate(value: string | undefined): string {
  const raw = String(value || "").trim();
  if (!raw) return "To be announced";

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;

  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "full",
    timeZone: "UTC",
  }).format(parsed);
}

function buildSubject(input: SendPassEmailInput): string {
  return `Your NEXUS pass · ${input.eventTitle || "your event"}`;
}

function buildText(input: SendPassEmailInput): string {
  const name = input.participantName || "there";
  const status = (input.status || "confirmed").toUpperCase();
  const lines = [
    `Hi ${name},`,
    "",
    `You are confirmed for ${input.eventTitle || "your event"}.`,
    `Show pass ${input.passCode} at the door.`,
    "",
    `Date: ${formatDate(input.eventDate)}`,
    `Venue: ${input.eventLocation || "Venue to be announced"}`,
    `Status: ${status}`,
  ];

  if (input.checkinUrl) {
    lines.push("", `Check-in desk: ${input.checkinUrl}`);
  }

  lines.push(
    "",
    "This message was prepared by the NEXUS Event OS workflow. Keep your pass code private.",
  );

  return lines.join("\n");
}

function buildHtml(input: SendPassEmailInput): string {
  const name = input.participantName || "there";
  const eventTitle = input.eventTitle || "your event";
  const status = input.status || "confirmed";
  const checkinUrl = input.checkinUrl || "";
  const message = `You are confirmed for ${eventTitle}. Show pass ${input.passCode} at the door.`;

  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#050806;font-family:Arial,Helvetica,sans-serif;color:#e7f0e2;">
    <div style="max-width:560px;margin:0 auto;border:1px solid #2a3b28;border-radius:18px;overflow:hidden;background:#0a100c;">
      <div style="padding:22px 24px;background:linear-gradient(120deg,#c8ff3d,#9dff1f);color:#081006;">
        <p style="margin:0;font-size:11px;letter-spacing:2.4px;font-weight:700;">NEXUS EVENT OS</p>
        <h1 style="margin:8px 0 0;font-size:23px;line-height:1.2;">${escapeHtml(eventTitle)}</h1>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 16px;font-size:15px;">Hi ${escapeHtml(name)},</p>
        <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#b6c6b8;">${escapeHtml(message)}</p>
        <div style="padding:16px;border:1px solid #34472f;border-radius:12px;background:#070d08;">
          <p style="margin:0 0 6px;font-size:10px;letter-spacing:1.7px;color:#8aa07e;">PASS CODE</p>
          <p style="margin:0;font-family:Consolas,monospace;font-size:24px;letter-spacing:3px;color:#c8ff3d;font-weight:700;">${escapeHtml(input.passCode)}</p>
        </div>
        <table style="width:100%;margin-top:18px;border-collapse:collapse;font-size:13px;color:#b6c6b8;">
          <tr><td style="padding:5px 0;color:#7f9183;">Date</td><td style="padding:5px 0;text-align:right;">${escapeHtml(formatDate(input.eventDate))}</td></tr>
          <tr><td style="padding:5px 0;color:#7f9183;">Venue</td><td style="padding:5px 0;text-align:right;">${escapeHtml(input.eventLocation || "Venue to be announced")}</td></tr>
          <tr><td style="padding:5px 0;color:#7f9183;">Status</td><td style="padding:5px 0;text-align:right;color:#58f0a7;text-transform:uppercase;">${escapeHtml(status)}</td></tr>
        </table>
        ${
          checkinUrl
            ? `<p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#809184;">Open the check-in desk and scan the QR pass from your registration screen, or type the pass code above: <a href="${escapeHtml(checkinUrl)}" style="color:#c8ff3d;">${escapeHtml(checkinUrl)}</a></p>`
            : ""
        }
        <p style="margin:18px 0 0;font-size:11px;color:#5f7063;">This message was prepared by the NEXUS n8n workflow. Keep your pass code private.</p>
      </div>
    </div>
  </body>
</html>`;
}

async function getTestAccount() {
  if (!testAccountPromise) {
    testAccountPromise = nodemailer.createTestAccount().catch((error) => {
      testAccountPromise = null;
      throw error;
    });
  }

  return testAccountPromise;
}

async function getMailConfig(): Promise<MailConfig> {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const secure = parseBoolean(process.env.SMTP_SECURE, false);
  const port = Number(process.env.SMTP_PORT || (secure ? 465 : 587));
  const useSecure = parseBoolean(process.env.SMTP_SECURE, port === 465);

  if (!host) {
    const account = await getTestAccount();

    return {
      mode: "test",
      transporter: nodemailer.createTransport({
        host: account.smtp.host,
        port: account.smtp.port,
        secure: account.smtp.secure,
        auth: { user: account.user, pass: account.pass },
        connectionTimeout: 8_000,
        greetingTimeout: 8_000,
        socketTimeout: 12_000,
      }),
      from: `"NEXUS Event OS (test)" <${account.user}>`,
    };
  }

  return {
    mode: "smtp",
    transporter: nodemailer.createTransport({
      host,
      port: Number.isFinite(port) && port > 0 ? port : 587,
      secure: useSecure,
      ...(user && pass ? { auth: { user, pass } } : {}),
      connectionTimeout: 8_000,
      greetingTimeout: 8_000,
      socketTimeout: 12_000,
    }),
    from:
      process.env.SMTP_FROM?.trim() ||
      (user ? `"NEXUS Event OS" <${user}>` : `"NEXUS Event OS" <no-reply@nexus.local>`),
  };
}

export async function sendPassEmail(
  input: SendPassEmailInput,
): Promise<SendPassEmailResult> {
  if (!EMAIL_PATTERN.test(String(input.to || "").trim())) {
    throw new Error("The participant email address is not valid.");
  }

  if (!String(input.passCode || "").trim()) {
    throw new Error("A pass code is required before sending the email.");
  }

  const config = await getMailConfig();
  const subject = buildSubject(input);

  const info = await config.transporter.sendMail({
    from: config.from,
    to: input.to.trim(),
    subject,
    text: buildText(input),
    html: buildHtml(input),
    headers: {
      "X-NEXUS-Event": input.eventTitle || "NEXUS Event OS",
    },
  });

  const accepted = Array.isArray(info.accepted)
    ? info.accepted.map((value) => String(value))
    : [];

  if (config.mode === "test") {
    const previewUrl = nodemailer.getTestMessageUrl(info);

    return {
      status: "test",
      note: previewUrl
        ? "SMTP test mode: the message was captured by an Ethereal inbox. Open the preview link to inspect it. Add SMTP_HOST, SMTP_USER, and SMTP_PASS to .env.local for real delivery."
        : "SMTP test mode: the message was captured by an Ethereal inbox. Add SMTP_HOST, SMTP_USER, and SMTP_PASS to .env.local for real delivery.",
      messageId: info.messageId,
      previewUrl: previewUrl || undefined,
      accepted,
    };
  }

  return {
    status: "sent",
    note: `The SMTP server accepted the message for ${input.to.trim()}.`,
    messageId: info.messageId,
    accepted,
  };
}
