import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Builds n8n/nexus-event-os.json from code that is readable in this file.
 * Each function below is serialized into a Code node, so keep it self-contained
 * and only use n8n globals such as $input and $().
 */

function asCode(fn) {
  return `return (${fn.toString()})();`;
}

function validateRequest() {
  const first = $input.first();
  let body = first ? first.json : {};

  if (body && body.body !== undefined) body = body.body;

  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      throw new Error("Webhook body must be valid JSON.");
    }
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error("Webhook body must be a JSON object.");
  }

  const columns = {
    events: ["title", "date", "location", "description", "capacity"],
    participants: ["name", "email"],
    registrations: ["event_id", "participant_id", "status", "notes"],
    attendance: ["registration_id", "time_in"],
    announcements: ["event_id", "message"],
  };

  const primaryKeys = {
    events: "event_id",
    participants: "participant_id",
    registrations: "registration_id",
    attendance: "attendance_id",
    announcements: "announcement_id",
  };

  const cleanData = (input, table) => {
    const source =
      input && typeof input === "object" && !Array.isArray(input) ? input : {};
    const data = {};

    for (const key of columns[table]) {
      const value = source[key];
      if (value === undefined || value === null) continue;
      data[key] = typeof value === "string" ? value.trim() : value;
    }

    if (table === "participants" && typeof data.email === "string") {
      data.email = data.email.toLowerCase();
    }

    return data;
  };

  const operation = String(body.operation || "crud").toLowerCase();

  if (operation === "register") {
    const event_id = String(body.event_id || "").trim();
    const participant_id = String(body.participant_id || "").trim();

    if (!event_id || !participant_id) {
      throw new Error("register requires event_id and participant_id.");
    }

    return [
      {
        json: {
          operation: "register",
          event_id,
          participant_id,
          status: "confirmed",
          notes: String(body.notes || "").trim(),
          participant_name: String(body.participant_name || "").trim(),
          participant_email: String(body.participant_email || "")
            .trim()
            .toLowerCase(),
          event_title: String(body.event_title || "").trim(),
          event_date: String(body.event_date || "").trim(),
          event_location: String(body.event_location || "").trim(),
          app_url: String(body.app_url || "http://localhost:3000").trim(),
        },
      },
    ];
  }

  if (operation === "checkin") {
    const registration_id = String(body.registration_id || "").trim();

    if (!registration_id) {
      throw new Error("checkin requires registration_id.");
    }

    return [
      {
        json: {
          operation: "checkin",
          registration_id,
          pass_code: String(body.pass_code || "").trim().toUpperCase(),
          participant_name: String(body.participant_name || "").trim(),
          participant_email: String(body.participant_email || "")
            .trim()
            .toLowerCase(),
          event_title: String(body.event_title || "").trim(),
          event_date: String(body.event_date || "").trim(),
          event_location: String(body.event_location || "").trim(),
        },
      },
    ];
  }

  if (operation !== "crud") {
    throw new Error("Unknown operation. Use crud, register, or checkin.");
  }

  const table = String(body.table || "").trim();
  const action = String(body.action || "").trim().toLowerCase();
  const id = body.id ? String(body.id).trim() : "";

  if (!columns[table]) {
    throw new Error(
      "Invalid table. Use events, participants, registrations, attendance, or announcements.",
    );
  }

  if (!["create", "read", "update", "delete"].includes(action)) {
    throw new Error("Invalid action. Use create, read, update, or delete.");
  }

  if ((action === "update" || action === "delete") && !id) {
    throw new Error("id is required for update and delete.");
  }

  const data = cleanData(body.data, table);

  if ((action === "create" || action === "update") && !Object.keys(data).length) {
    throw new Error("data is required for create and update.");
  }

  if (action === "read" || action === "delete") {
    return [
      {
        json: {
          operation: "crud",
          table,
          action,
          id,
          id_field: primaryKeys[table],
        },
      },
    ];
  }

  return [
    {
      json: {
        operation: "crud",
        table,
        action,
        id,
        id_field: primaryKeys[table],
        ...data,
      },
    },
  ];
}

function buildConfirmation() {
  const created = ($input.first() && $input.first().json) || {};
  const request = $("Validate Request").first().json;

  if (!created.registration_id || !created.pass_code) {
    throw new Error(
      "Supabase did not return the created registration and pass code. Check the registrations table defaults.",
    );
  }

  const escapeHtml = (value) =>
    String(value == null ? "" : value).replace(
      /[&<>"']/g,
      (character) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[character],
    );

  const participantName = request.participant_name || "there";
  const participantEmail = request.participant_email || "";
  const eventTitle = request.event_title || "your event";
  const eventDate = request.event_date || "";
  const eventLocation = request.event_location || "Venue to be announced";
  const passCode = created.pass_code;
  const status = created.status || "confirmed";
  const appUrl = String(request.app_url || "http://localhost:3000").replace(
    /\/+$/,
    "",
  );
  const checkinUrl = appUrl + "/attendance";

  const message =
    "You are confirmed for " +
    eventTitle +
    ". Show pass " +
    passCode +
    " at the door.";

  const confirmation = {
    registration_id: created.registration_id,
    pass_code: passCode,
    status,
    event_title: eventTitle,
    event_date: eventDate,
    event_location: eventLocation,
    participant_name: participantName,
    participant_email: participantEmail,
    message,
    checkin_url: checkinUrl,
  };

  const subject = "Your NEXUS pass · " + eventTitle;

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#050806;font-family:Arial,Helvetica,sans-serif;color:#e7f0e2;">
    <div style="max-width:560px;margin:0 auto;border:1px solid #2a3b28;border-radius:18px;overflow:hidden;background:#0a100c;">
      <div style="padding:22px 24px;background:linear-gradient(120deg,#c8ff3d,#9dff1f);color:#081006;">
        <p style="margin:0;font-size:11px;letter-spacing:2.4px;font-weight:700;">NEXUS EVENT OS</p>
        <h1 style="margin:8px 0 0;font-size:23px;line-height:1.2;">${escapeHtml(eventTitle)}</h1>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 16px;font-size:15px;">Hi ${escapeHtml(participantName)},</p>
        <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#b6c6b8;">${escapeHtml(message)}</p>
        <div style="padding:16px;border:1px solid #34472f;border-radius:12px;background:#070d08;">
          <p style="margin:0 0 6px;font-size:10px;letter-spacing:1.7px;color:#8aa07e;">PASS CODE</p>
          <p style="margin:0;font-family:Consolas,monospace;font-size:24px;letter-spacing:3px;color:#c8ff3d;font-weight:700;">${escapeHtml(passCode)}</p>
        </div>
        <table style="width:100%;margin-top:18px;border-collapse:collapse;font-size:13px;color:#b6c6b8;">
          <tr><td style="padding:5px 0;color:#7f9183;">Date</td><td style="padding:5px 0;text-align:right;">${escapeHtml(eventDate || "To be announced")}</td></tr>
          <tr><td style="padding:5px 0;color:#7f9183;">Venue</td><td style="padding:5px 0;text-align:right;">${escapeHtml(eventLocation)}</td></tr>
          <tr><td style="padding:5px 0;color:#7f9183;">Status</td><td style="padding:5px 0;text-align:right;color:#58f0a7;text-transform:uppercase;">${escapeHtml(status)}</td></tr>
        </table>
        <p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#809184;">Open the check-in desk and scan the QR pass from your registration screen, or type the pass code above: <a href="${escapeHtml(checkinUrl)}" style="color:#c8ff3d;">${escapeHtml(checkinUrl)}</a></p>
        <p style="margin:18px 0 0;font-size:11px;color:#5f7063;">This message was prepared by the NEXUS n8n workflow. Keep your pass code private.</p>
      </div>
    </div>
  </body>
</html>`;

  return [
    {
      json: {
        ...confirmation,
        email: {
          to: participantEmail,
          subject,
          status: "prepared",
          note:
            "Enable the Send Registration Email node and attach an SMTP credential to deliver this message.",
        },
        email_subject: subject,
        email_html: html,
      },
    },
  ];
}

function formatRegisterResponse() {
  const data = $("Build Confirmation").first().json;
  const email = { ...(data.email || {}) };

  try {
    const emailResult = $("Send Registration Email").first().json;
    if (emailResult && emailResult.error) {
      email.status = "failed";
      email.note = String(emailResult.error);
    } else if (
      emailResult &&
      (emailResult.accepted || emailResult.messageId || emailResult.response)
    ) {
      email.status = "sent";
      email.note = "The SMTP server accepted the message.";
    }
  } catch {
    // The email node is disabled or has not produced data yet. Keep "prepared".
  }

  return [
    {
      json: {
        registration_id: data.registration_id,
        pass_code: data.pass_code,
        status: data.status,
        confirmation: {
          registration_id: data.registration_id,
          pass_code: data.pass_code,
          status: data.status,
          event_title: data.event_title,
          event_date: data.event_date,
          event_location: data.event_location,
          participant_name: data.participant_name,
          participant_email: data.participant_email,
          message: data.message,
        },
        email,
        checkin_url: data.checkin_url,
      },
    },
  ];
}

function formatReadResponse() {
  const rows = $input
    .all()
    .map((item) => item.json)
    .filter(
      (row) =>
        row &&
        typeof row === "object" &&
        !Array.isArray(row) &&
        Object.keys(row).length > 0,
    );

  return [{ json: { data: rows } }];
}

function verifyRegistration() {
  const registration = ($input.first() && $input.first().json) || {};
  const request = $("Validate Request").first().json;

  if (!registration.registration_id) {
    throw new Error(
      "No registration matches that pass. Check the code or scan the correct QR pass.",
    );
  }

  if (registration.status !== "confirmed") {
    throw new Error(
      "This pass is " +
        registration.status +
        ". Only confirmed registrations can check in.",
    );
  }

  if (
    request.pass_code &&
    registration.pass_code &&
    String(request.pass_code).toUpperCase() !==
      String(registration.pass_code).toUpperCase()
  ) {
    throw new Error(
      "The scanned pass code does not match this registration.",
    );
  }

  return [
    {
      json: {
        registration_id: registration.registration_id,
        pass_code: registration.pass_code,
        status: registration.status,
        participant_id: registration.participant_id,
        event_id: registration.event_id,
        participant_name:
          request.participant_name || registration.participant_name || "Participant",
        participant_email:
          request.participant_email || registration.participant_email || "",
        event_title: request.event_title || "Event",
        event_date: request.event_date || "",
        event_location: request.event_location || "",
      },
    },
  ];
}

function attendanceDecision() {
  const context = $("Verify Registration").first().json;
  const existing = $input
    .all()
    .map((item) => item.json)
    .filter((row) => row && row.attendance_id);

  if (existing.length > 0) {
    return [
      {
        json: {
          ...context,
          mode: "existing",
          existing_attendance: existing[0],
        },
      },
    ];
  }

  return [{ json: { ...context, mode: "new" } }];
}

function formatNewCheckin() {
  const row = ($input.first() && $input.first().json) || {};
  const context = $("Attendance Decision").first().json;

  if (!row.attendance_id) {
    throw new Error(
      "Supabase did not return the attendance row. Check the attendance table permissions.",
    );
  }

  return [
    {
      json: {
        attendance_id: row.attendance_id,
        registration_id: row.registration_id || context.registration_id,
        time_in: row.time_in,
        already_checked_in: false,
        pass_code: context.pass_code,
        participant_name: context.participant_name,
        participant_email: context.participant_email,
        event_title: context.event_title,
        event_date: context.event_date,
        event_location: context.event_location,
        message: "Check-in confirmed.",
      },
    },
  ];
}

function formatDuplicateCheckin() {
  const context = $("Attendance Decision").first().json;
  const existing = context.existing_attendance || {};

  return [
    {
      json: {
        attendance_id: existing.attendance_id,
        registration_id: existing.registration_id || context.registration_id,
        time_in: existing.time_in,
        already_checked_in: true,
        pass_code: context.pass_code,
        participant_name: context.participant_name,
        participant_email: context.participant_email,
        event_title: context.event_title,
        event_date: context.event_date,
        event_location: context.event_location,
        message: "This pass was already used.",
      },
    },
  ];
}

function throwUnknownAction() {
  throw new Error(
    "Unknown CRUD action. Use create, read, update, or delete.",
  );
}

function throwUnknownOperation() {
  throw new Error("Unknown operation. Use crud, register, or checkin.");
}

/* ——— Helpers for the workflow JSON ——— */

function switchNode({ name, id, position, rules, fallback = true }) {
  return {
    parameters: {
      mode: "rules",
      rules: {
        values: rules.map((rule) => ({
          conditions: {
            options: {
              caseSensitive: true,
              leftValue: "",
              typeValidation: "strict",
              version: 2,
            },
            conditions: [
              {
                id: `${id}-${rule.key}`,
                leftValue: rule.left,
                rightValue: rule.right,
                operator: { type: "string", operation: "equals" },
              },
            ],
            combinator: "and",
          },
          renameOutput: true,
          outputKey: rule.key,
        })),
      },
      options: fallback ? { fallbackOutput: "extra" } : {},
    },
    type: "n8n-nodes-base.switch",
    typeVersion: 3.2,
    position,
    id,
    name,
  };
}

function supabaseNode({
  name,
  id,
  position,
  operation,
  tableId,
  filters,
  inputsToIgnore,
  returnAll = false,
  alwaysOutputData = false,
  orderBy,
}) {
  const parameters = {
    authentication: "secretKey",
    resource: "row",
    operation,
    tableId,
  };

  if (operation === "getAll") {
    parameters.returnAll = returnAll;
    if (orderBy) parameters.orderBy = orderBy;
    if (filters) {
      parameters.filterType = "manual";
      parameters.matchType = "allFilters";
      parameters.filters = { conditions: filters };
    }
  }

  if (operation === "update" || operation === "delete") {
    parameters.filterType = "manual";
    parameters.matchType = "allFilters";
    parameters.filters = { conditions: filters };
  }

  if (operation === "create" || operation === "update") {
    parameters.dataToSend = "autoMapInputData";
    parameters.inputsToIgnore = inputsToIgnore;
  }

  return {
    parameters,
    type: "n8n-nodes-base.supabase",
    typeVersion: 1,
    position,
    id,
    name,
    ...(alwaysOutputData ? { alwaysOutputData: true } : {}),
  };
}

function codeNode({ name, id, position, code }) {
  return {
    parameters: { jsCode: code },
    type: "n8n-nodes-base.code",
    typeVersion: 2,
    position,
    id,
    name,
  };
}

/* ——— Workflow nodes ——— */

const nodes = [
  {
    parameters: {
      content:
        "## NEXUS Event OS — unified workflow\n\nWebhook path: **nexus-events**\n\n**Setup**\n1. Create a Supabase credential: Project URL + `service_role` key.\n2. Open every Supabase node and select that credential.\n3. Save, then **Activate** the workflow.\n4. Copy the **Production** URL into `.env.local` as `NEXT_PUBLIC_N8N_WEBHOOK_URL`.\n\n**One webhook covers**\n- generic CRUD for all 5 tables\n- `operation: register` → registration + pass + email\n- `operation: checkin` → QR attendance + duplicate detection\n\nNever put the Supabase key in Next.js.",
      height: 430,
      width: 430,
      color: 4,
    },
    type: "n8n-nodes-base.stickyNote",
    typeVersion: 1,
    position: [-720, 80],
    id: "note-overview",
    name: "Overview",
  },
  {
    parameters: {
      content:
        "## Request contract\n\n**CRUD**\n`{ table, action: create|read|update|delete, id?, data? }`\n\n**Register**\n`{ operation: register, event_id, participant_id, participant_name, participant_email, event_title, event_date, event_location, notes?, app_url? }`\n\n**Check in**\n`{ operation: checkin, registration_id, pass_code? }`\n\nResponses are JSON. List reads return `{ data: [...] }`.",
      height: 340,
      width: 360,
      color: 5,
    },
    type: "n8n-nodes-base.stickyNote",
    typeVersion: 1,
    position: [-720, 560],
    id: "note-contract",
    name: "Contract",
  },
  {
    parameters: {
      content:
        "## Optional email\n\nThis node is **disabled by default** so the demo runs without SMTP.\n\nTo deliver real confirmations:\n1. Add an SMTP credential.\n2. Change `From Email` to a real sender.\n3. Enable this node.\n\nThe registration response still returns the pass while this node is disabled.",
      height: 270,
      width: 330,
      color: 3,
    },
    type: "n8n-nodes-base.stickyNote",
    typeVersion: 1,
    position: [1150, -260],
    id: "note-email",
    name: "Email setup",
  },
  {
    parameters: {
      httpMethod: "POST",
      path: "nexus-events",
      responseMode: "responseNode",
      options: {
        allowedOrigins: "*",
      },
    },
    type: "n8n-nodes-base.webhook",
    typeVersion: 2.1,
    position: [0, 300],
    id: "nexus-webhook",
    name: "NEXUS Webhook",
    webhookId: "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
  },
  codeNode({
    name: "Validate Request",
    id: "validate-request",
    position: [240, 300],
    code: asCode(validateRequest),
  }),
  switchNode({
    name: "Operation Switch",
    id: "operation-switch",
    position: [500, 300],
    rules: [
      { key: "crud", left: "={{ $json.operation }}", right: "crud" },
      { key: "register", left: "={{ $json.operation }}", right: "register" },
      { key: "checkin", left: "={{ $json.operation }}", right: "checkin" },
    ],
  }),
  switchNode({
    name: "CRUD Switch",
    id: "crud-switch",
    position: [760, 60],
    rules: [
      { key: "read", left: "={{ $json.action }}", right: "read" },
      { key: "create", left: "={{ $json.action }}", right: "create" },
      { key: "update", left: "={{ $json.action }}", right: "update" },
      { key: "delete", left: "={{ $json.action }}", right: "delete" },
    ],
  }),
  supabaseNode({
    name: "Supabase Read",
    id: "supabase-read",
    position: [1030, -120],
    operation: "getAll",
    tableId: "={{ $json.table }}",
    returnAll: true,
    alwaysOutputData: true,
    orderBy: "={{ $json.id_field }}",
  }),
  supabaseNode({
    name: "Supabase Create",
    id: "supabase-create",
    position: [1030, 40],
    operation: "create",
    tableId: "={{ $json.table }}",
    inputsToIgnore: "operation,table,action,id,id_field",
    alwaysOutputData: true,
  }),
  supabaseNode({
    name: "Supabase Update",
    id: "supabase-update",
    position: [1030, 200],
    operation: "update",
    tableId: "={{ $json.table }}",
    filters: [
      {
        keyName: "={{ $json.id_field }}",
        condition: "eq",
        keyValue: "={{ $json.id }}",
      },
    ],
    inputsToIgnore: "operation,table,action,id,id_field",
    alwaysOutputData: true,
  }),
  supabaseNode({
    name: "Supabase Delete",
    id: "supabase-delete",
    position: [1030, 360],
    operation: "delete",
    tableId: "={{ $json.table }}",
    filters: [
      {
        keyName: "={{ $json.id_field }}",
        condition: "eq",
        keyValue: "={{ $json.id }}",
      },
    ],
    alwaysOutputData: true,
  }),
  codeNode({
    name: "Unknown Action",
    id: "unknown-action",
    position: [1030, 520],
    code: asCode(throwUnknownAction),
  }),
  codeNode({
    name: "Format Read Response",
    id: "format-read-response",
    position: [1300, -120],
    code: asCode(formatReadResponse),
  }),
  supabaseNode({
    name: "Create Registration",
    id: "create-registration",
    position: [760, 700],
    operation: "create",
    tableId: "registrations",
    inputsToIgnore:
      "operation,participant_name,participant_email,event_title,event_date,event_location,app_url",
    alwaysOutputData: true,
  }),
  codeNode({
    name: "Build Confirmation",
    id: "build-confirmation",
    position: [1020, 700],
    code: asCode(buildConfirmation),
  }),
  {
    parameters: {
      resource: "email",
      operation: "send",
      fromEmail: "NEXUS Event OS <events@example.com>",
      toEmail: "={{ $json.participant_email }}",
      subject: "={{ $json.email_subject }}",
      emailFormat: "html",
      html: "={{ $json.email_html }}",
      options: {
        appendAttribution: false,
      },
    },
    type: "n8n-nodes-base.emailSend",
    typeVersion: 2.1,
    position: [1300, 570],
    id: "send-registration-email",
    name: "Send Registration Email",
    disabled: true,
    onError: "continueRegularOutput",
  },
  codeNode({
    name: "Format Register Response",
    id: "format-register-response",
    position: [1300, 740],
    code: asCode(formatRegisterResponse),
  }),
  supabaseNode({
    name: "Get Registration",
    id: "get-registration",
    position: [760, 930],
    operation: "getAll",
    tableId: "registrations",
    filters: [
      {
        keyName: "registration_id",
        condition: "eq",
        keyValue: "={{ $json.registration_id }}",
      },
    ],
    alwaysOutputData: true,
    orderBy: "registration_id",
  }),
  codeNode({
    name: "Verify Registration",
    id: "verify-registration",
    position: [1020, 930],
    code: asCode(verifyRegistration),
  }),
  supabaseNode({
    name: "Get Attendance",
    id: "get-attendance",
    position: [1280, 930],
    operation: "getAll",
    tableId: "attendance",
    filters: [
      {
        keyName: "registration_id",
        condition: "eq",
        keyValue: "={{ $json.registration_id }}",
      },
    ],
    alwaysOutputData: true,
    orderBy: "time_in",
  }),
  codeNode({
    name: "Attendance Decision",
    id: "attendance-decision",
    position: [1540, 930],
    code: asCode(attendanceDecision),
  }),
  switchNode({
    name: "Attendance Exists?",
    id: "attendance-exists-switch",
    position: [1800, 930],
    rules: [
      { key: "existing", left: "={{ $json.mode }}", right: "existing" },
      { key: "new", left: "={{ $json.mode }}", right: "new" },
    ],
    fallback: false,
  }),
  supabaseNode({
    name: "Create Attendance",
    id: "create-attendance",
    position: [2060, 1060],
    operation: "create",
    tableId: "attendance",
    inputsToIgnore:
      "mode,existing_attendance,pass_code,status,participant_id,event_id,participant_name,participant_email,event_title,event_date,event_location",
    alwaysOutputData: true,
  }),
  codeNode({
    name: "Format New Check-in",
    id: "format-new-checkin",
    position: [2320, 1060],
    code: asCode(formatNewCheckin),
  }),
  codeNode({
    name: "Format Duplicate Check-in",
    id: "format-duplicate-checkin",
    position: [2060, 830],
    code: asCode(formatDuplicateCheckin),
  }),
  codeNode({
    name: "Unknown Operation",
    id: "unknown-operation",
    position: [760, 1220],
    code: asCode(throwUnknownOperation),
  }),
  {
    parameters: {
      respondWith: "firstIncomingItem",
      options: {
        enableStreaming: false,
      },
    },
    type: "n8n-nodes-base.respondToWebhook",
    typeVersion: 1.5,
    position: [2620, 430],
    id: "respond-to-webhook",
    name: "Respond to Webhook",
  },
];

const respondConnection = [
  { node: "Respond to Webhook", type: "main", index: 0 },
];

const connections = {
  "NEXUS Webhook": {
    main: [[{ node: "Validate Request", type: "main", index: 0 }]],
  },
  "Validate Request": {
    main: [[{ node: "Operation Switch", type: "main", index: 0 }]],
  },
  "Operation Switch": {
    main: [
      [{ node: "CRUD Switch", type: "main", index: 0 }],
      [{ node: "Create Registration", type: "main", index: 0 }],
      [{ node: "Get Registration", type: "main", index: 0 }],
      [{ node: "Unknown Operation", type: "main", index: 0 }],
    ],
  },
  "CRUD Switch": {
    main: [
      [{ node: "Supabase Read", type: "main", index: 0 }],
      [{ node: "Supabase Create", type: "main", index: 0 }],
      [{ node: "Supabase Update", type: "main", index: 0 }],
      [{ node: "Supabase Delete", type: "main", index: 0 }],
      [{ node: "Unknown Action", type: "main", index: 0 }],
    ],
  },
  "Supabase Read": {
    main: [[{ node: "Format Read Response", type: "main", index: 0 }]],
  },
  "Supabase Create": { main: [respondConnection] },
  "Supabase Update": { main: [respondConnection] },
  "Supabase Delete": { main: [respondConnection] },
  "Format Read Response": { main: [respondConnection] },
  "Create Registration": {
    main: [[{ node: "Build Confirmation", type: "main", index: 0 }]],
  },
  "Build Confirmation": {
    main: [
      [
        { node: "Send Registration Email", type: "main", index: 0 },
        { node: "Format Register Response", type: "main", index: 0 },
      ],
    ],
  },
  "Format Register Response": { main: [respondConnection] },
  "Get Registration": {
    main: [[{ node: "Verify Registration", type: "main", index: 0 }]],
  },
  "Verify Registration": {
    main: [[{ node: "Get Attendance", type: "main", index: 0 }]],
  },
  "Get Attendance": {
    main: [[{ node: "Attendance Decision", type: "main", index: 0 }]],
  },
  "Attendance Decision": {
    main: [[{ node: "Attendance Exists?", type: "main", index: 0 }]],
  },
  "Attendance Exists?": {
    main: [
      [{ node: "Format Duplicate Check-in", type: "main", index: 0 }],
      [{ node: "Create Attendance", type: "main", index: 0 }],
    ],
  },
  "Create Attendance": {
    main: [[{ node: "Format New Check-in", type: "main", index: 0 }]],
  },
  "Format New Check-in": { main: [respondConnection] },
  "Format Duplicate Check-in": { main: [respondConnection] },
};

const workflow = {
  name: "NEXUS Event OS — CRUD + QR Attendance",
  nodes,
  connections,
  pinData: {},
  settings: {
    executionOrder: "v1",
  },
  staticData: null,
  meta: {
    templateCredsSetupCompleted: false,
  },
  active: false,
  tags: [],
};

const out = join(dirname(fileURLToPath(import.meta.url)), "nexus-event-os.json");
writeFileSync(out, JSON.stringify(workflow, null, 2));
console.log("Wrote", out);
console.log(`${nodes.length} nodes`);
