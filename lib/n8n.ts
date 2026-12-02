import type {
  CheckInRequest,
  CheckInResult,
  RegisterRequest,
  RegisterResult,
  TableName,
} from "@/lib/types";

export type CrudAction = "create" | "read" | "update" | "delete";

export type CrudRequest = {
  table: TableName;
  action: CrudAction;
  id?: string;
  data?: Record<string, unknown>;
};

export type WebhookRequest = CrudRequest | RegisterRequest | CheckInRequest;

const apiRoute = "/api/n8n";

function errorMessage(payload: unknown, fallback: string): string {
  if (typeof payload === "string" && payload.trim()) {
    return payload.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 400);
  }

  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    for (const key of ["message", "error", "details", "hint", "description"]) {
      const value = record[key];
      if (typeof value === "string" && value.trim()) return value;
      if (value && typeof value === "object") {
        const nested = errorMessage(value, "");
        if (nested) return nested;
      }
    }
  }

  return fallback;
}

function unwrap(payload: unknown): unknown {
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const obj = payload as Record<string, unknown>;

    if (obj.error) {
      throw new Error(errorMessage(obj, "The n8n workflow returned an error."));
    }
    if (obj.ok === false || obj.success === false) {
      throw new Error(errorMessage(obj, "The n8n workflow rejected the request."));
    }
    if (Array.isArray(obj.data)) return obj.data;
    if (Array.isArray(obj.records)) return obj.records;
    if (Array.isArray(obj.items)) return obj.items;
    if (obj.data !== undefined) return obj.data;
  }

  return payload;
}

function normalizeRows<T>(payload: unknown): T[] {
  const value = unwrap(payload);

  if (value == null || value === "") return [];
  if (Array.isArray(value)) return value as T[];

  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (obj.json && typeof obj.json === "object") {
      return normalizeRows<T>(obj.json);
    }
    return [value as T];
  }

  throw new Error("The n8n workflow returned an unexpected response.");
}

export async function callN8nRows<T>(request: WebhookRequest): Promise<T[]> {
  const controller = new AbortController();
  // The API route waits up to 30s for n8n, then up to 20s for SMTP delivery.
  const timer = setTimeout(() => controller.abort(), 55_000);

  let response: Response;

  try {
    response = await fetch(apiRoute, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error(
        "The n8n workflow took too long to respond. Check the n8n Executions tab.",
      );
    }

    throw new Error(
      "Could not reach the NEXUS API route. Make sure the Next.js dev server is running.",
    );
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text();
  let payload: unknown = text;

  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }

  if (!response.ok) {
    throw new Error(
      errorMessage(
        payload,
        `The n8n webhook failed with status ${response.status}.`,
      ),
    );
  }

  return normalizeRows<T>(payload);
}

export async function callN8nOne<T>(request: WebhookRequest): Promise<T> {
  const rows = await callN8nRows<T>(request);
  if (!rows.length) {
    throw new Error("The n8n workflow returned no data for this request.");
  }
  return rows[0];
}

export async function registerStudent(
  request: Omit<RegisterRequest, "operation" | "app_url">,
): Promise<RegisterResult> {
  return callN8nOne<RegisterResult>({
    operation: "register",
    ...request,
    app_url:
      typeof window === "undefined" ? undefined : window.location.origin,
  });
}

export async function checkInStudent(
  request: Omit<CheckInRequest, "operation">,
): Promise<CheckInResult> {
  const result = await callN8nOne<CheckInResult>({
    operation: "checkin",
    ...request,
  });

  if (!result.attendance_id) {
    throw new Error(
      errorMessage(result, "Check-in succeeded but n8n returned no attendance row."),
    );
  }

  return result;
}
