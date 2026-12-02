import { sendPassEmail } from "@/lib/email";

const webhookUrl =
  process.env.N8N_WEBHOOK_URL ?? process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL;

export const runtime = "nodejs";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function registrationRecord(payload: unknown): Record<string, unknown> | null {
  if (Array.isArray(payload)) return registrationRecord(payload[0]);

  const record = asRecord(payload);
  if (!record) return null;

  const json = asRecord(record.json);
  if (json) return json;

  const data = asRecord(record.data);
  if (data) return data;

  return record;
}

async function withTimeout<T>(
  promise: Promise<T>,
  milliseconds: number,
  message: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), milliseconds);
  });

  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * n8n prepares the pass and the HTML email. When its Send Registration Email
 * node is disabled (or fails), this route delivers the same message over SMTP.
 * The recipient comes from n8n's registration response, never from a
 * client-supplied address, so this cannot be used as an open relay.
 */
async function deliverRegistrationEmail(
  text: string,
  request: unknown,
): Promise<string> {
  let payload: unknown;

  try {
    payload = JSON.parse(text);
  } catch {
    return text;
  }

  const result = registrationRecord(payload);
  if (!result) return text;

  const email = asRecord(result.email) ?? {};
  if (String(email.status || "").toLowerCase() === "sent") return text;

  // n8n nests the participant/event fields under `confirmation`; accept both
  // shapes so the email still works if the workflow flattens them later.
  const confirmation = asRecord(result.confirmation) ?? {};
  const to = String(
    result.participant_email || confirmation.participant_email || email.to || "",
  ).trim();
  const passCode = String(
    result.pass_code || confirmation.pass_code || "",
  ).trim();
  if (!to || !passCode) return text;

  const requestBody = asRecord(request) ?? {};
  const eventTitle = String(
    result.event_title || confirmation.event_title || "",
  ).trim();
  const appUrl = String(requestBody.app_url || "")
    .trim()
    .replace(/\/+$/, "");
  const checkinUrl =
    String(result.checkin_url || "").trim() ||
    (appUrl ? `${appUrl}/attendance` : "");

  try {
    const delivery = await withTimeout(
      sendPassEmail({
        to,
        participantName: String(
          result.participant_name || confirmation.participant_name || "",
        ).trim(),
        participantEmail: to,
        eventTitle,
        eventDate: String(
          result.event_date || confirmation.event_date || "",
        ).trim(),
        eventLocation: String(
          result.event_location || confirmation.event_location || "",
        ).trim(),
        passCode,
        status: String(result.status || confirmation.status || "confirmed").trim(),
        registrationId: String(
          result.registration_id || confirmation.registration_id || "",
        ).trim(),
        checkinUrl,
      }),
      20_000,
      "SMTP delivery timed out. Check the SMTP host, port, and credentials.",
    );

    result.email = {
      to,
      subject: String(
        email.subject ||
          `Your NEXUS pass · ${eventTitle || "your event"}`,
      ),
      status: delivery.status,
      note: delivery.note,
      ...(delivery.previewUrl ? { preview_url: delivery.previewUrl } : {}),
    };
  } catch (error) {
    result.email = {
      to,
      subject: String(
        email.subject ||
          `Your NEXUS pass · ${eventTitle || "your event"}`,
      ),
      status: "failed",
      note:
        error instanceof Error ? error.message : "SMTP delivery failed.",
    };
  }

  return JSON.stringify(payload);
}

function upstreamMessage(body: string): string {
  try {
    const payload = JSON.parse(body) as Record<string, unknown>;
    for (const key of ["message", "error", "description", "hint"]) {
      const value = payload[key];
      if (typeof value === "string" && value.trim()) return value.trim();
    }
  } catch {
    // Fall through to the plain-text cleanup below.
  }

  return body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Same-origin proxy for the n8n webhook.
 *
 * The browser calls this route instead of n8n directly. That keeps the
 * project rule intact (no Supabase client in Next.js, every write still goes
 * through n8n) while avoiding CORS responses that hide n8n's real error.
 */
export async function POST(request: Request) {
  if (!webhookUrl) {
    return Response.json(
      {
        error:
          "Missing NEXT_PUBLIC_N8N_WEBHOOK_URL. Add it to .env.local, then restart the dev server.",
      },
      { status: 500 },
    );
  }

  const body = await request.text();
  if (!body) {
    return Response.json(
      { error: "The n8n request body is empty." },
      { status: 400 },
    );
  }

  let requestPayload: Record<string, unknown> | null = null;
  try {
    requestPayload = asRecord(JSON.parse(body));
  } catch {
    // n8n will return the real validation error for malformed JSON.
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);

  try {
    const response = await fetch(webhookUrl.replace(/\/+$/, ""), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      cache: "no-store",
      signal: controller.signal,
    });

    const text = await response.text();
    clearTimeout(timer);

    if (!response.ok) {
      const detail = upstreamMessage(text);
      const inactive = /not registered|workflow must be active/i.test(detail);

      return Response.json(
        {
          error: inactive
            ? "The n8n workflow is not active. Open the workflow in n8n and click Publish (or toggle Active), then try again."
            : `The n8n workflow failed with HTTP ${response.status}. Open the workflow's Executions tab and check which node failed.${
                detail ? ` n8n says: ${detail.slice(0, 400)}` : ""
              }`,
        },
        { status: response.status },
      );
    }

    const delivered =
      requestPayload?.operation === "register"
        ? await deliverRegistrationEmail(text, requestPayload)
        : text;

    return new Response(delivered, {
      status: response.status,
      headers: {
        "content-type":
          response.headers.get("content-type") ?? "application/json",
      },
    });
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";

    return Response.json(
      {
        error: aborted
          ? "The n8n workflow took too long to respond. Check the n8n Executions tab."
          : "Could not reach n8n from the Next.js server. Verify NEXT_PUBLIC_N8N_WEBHOOK_URL and make sure the n8n instance is online.",
      },
      { status: aborted ? 504 : 502 },
    );
  } finally {
    clearTimeout(timer);
  }
}
