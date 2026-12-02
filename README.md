# NEXUS Event OS — WS101 Final Project

Event management + QR attendance, built with **Next.js**, **one unified n8n workflow**, and **Supabase**.

```
Next.js (browser)
      │  fetch → POST /api/n8n (same-origin)
      ▼
Next.js API route (server-side proxy)
      │  POST JSON
      ▼
n8n webhook  /webhook/nexus-events
      │  Supabase node (service_role)
      ▼
Supabase PostgreSQL
      ▲
      └── JSON response → pass / rows / check-in result
```

**The rule:** Next.js does **not** import `@supabase/supabase-js` and holds no Supabase key. Every read and write goes through n8n.

## What the app does

| Area | Capability |
| :--- | :--- |
| Events | Full CRUD, capacity, venue, description, upcoming/past filters |
| Participants | Full CRUD, unique email, pass and scan counts |
| Registrations | Full CRUD + student registration flow, unique QR pass per registration |
| Attendance | Browser QR scanner, manual code entry, duplicate detection, edit/delete rows |
| Announcements | Full CRUD, linked to events, live preview, event coverage |
| Architecture | Visual data flow, webhook contract, five-table schema, demo checklist |

The design is black + neon green + glassmorphism, with hover states, ambient orbs, animated counters, page transitions, and a QR pass ticket.

---

## 1. Create the Supabase database

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**.
3. Paste and run [`supabase/schema.sql`](supabase/schema.sql).
   - This is a **demo reset script**: it drops the app tables first.
   - It creates the five required tables, keys, foreign keys, indexes, RLS policies, and the `attendance_detail` view.
4. Optional: run [`supabase/seed.sql`](supabase/seed.sql) for demo rows.
5. In **Table Editor**, confirm:
   - `events`
   - `participants`
   - `registrations`
   - `attendance`
   - `announcements`
6. From **Project Settings → API**, copy:
   - Project URL (`https://xxxxx.supabase.co`)
   - `service_role` key — used **only inside n8n**

### Schema at a glance

| Table | Primary key | Key columns | Relationship |
| :--- | :--- | :--- | :--- |
| `events` | `event_id` | title, date, location, description, capacity | Parent of registrations + announcements |
| `participants` | `participant_id` | name, unique email | Parent of registrations |
| `registrations` | `registration_id` | event_id, participant_id, pass_code, status, notes | FK → events + participants |
| `attendance` | `attendance_id` | registration_id, time_in | One row per registration |
| `announcements` | `announcement_id` | event_id, message | FK → events |

Extra behavior baked into SQL:

- `pass_code` default: `NX-` + 8 uppercase hex characters
- `unique (event_id, participant_id)` blocks duplicate registrations
- `unique (registration_id)` on attendance blocks duplicate check-ins
- `on delete cascade` keeps child tables consistent

---

## 2. Import the n8n workflow

Use n8n Cloud, n8n Desktop, or local (`npx n8n` / Docker). Local default: `http://localhost:5678`.

1. In n8n, create a **Supabase credential**:
   - Host: your Project URL (`https://xxxxx.supabase.co`)
   - Service Role Secret: your `service_role` key
   - Name it `NEXUS Supabase`
2. **Workflows → Import from File** → [`n8n/nexus-event-os.json`](n8n/nexus-event-os.json).
3. Open **every Supabase node** and select that credential. There are eight:
   - Supabase Read / Create / Update / Delete
   - Create Registration
   - Get Registration
   - Get Attendance
   - Create Attendance
4. Click **Save**, then click **Publish** (older n8n versions call this **Active**).
5. Open the **NEXUS Webhook** node and copy the **Production URL**.
   - It ends in `/webhook/nexus-events`
   - Do **not** use the Test URL unless you click **Listen for test event** before every request.

### Workflow branches

```
NEXUS Webhook
  → Validate Request (Code)
  → Operation Switch
      ├── crud     → CRUD Switch → Supabase Read/Create/Update/Delete
      ├── register → Create Registration → Build Confirmation
      │                                  ├── Send Registration Email (optional n8n SMTP)
      │                                  └── Format Register Response
      └── checkin  → Get Registration → Verify Registration
                       → Get Attendance → Attendance Decision
                           ├── existing → Format Duplicate Check-in
                           └── new      → Create Attendance → Format New Check-in
  → Respond to Webhook (JSON)
```

### Email delivery

n8n always builds the HTML confirmation. Delivery happens in one of two ways:

1. **Next.js SMTP (recommended, no n8n editing):** set `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` in `.env.local`. The `/api/n8n` route sends the message after n8n creates the registration.
2. **n8n Send Email node:** add an SMTP credential in n8n, attach it to **Send Registration Email**, change **From Email**, and enable the node. The Next.js route sees `email.status = "sent"` and does not send a duplicate.

With no SMTP config, the server uses a free Ethereal test inbox. The pass modal shows **Open preview** instead of claiming the participant received it. That keeps the demo runnable without credentials while making the difference between a test capture and a real delivery obvious.

#### Gmail SMTP (fastest real delivery)

1. Turn on 2-Step Verification in your Google Account.
2. Create an **App Password** (Google Account → Security → App Passwords).
3. Add this to `.env.local`:

   ```env
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_SECURE=true
   SMTP_USER=your-address@gmail.com
   SMTP_PASS=your-16-character-app-password
   SMTP_FROM="NEXUS Event OS <your-address@gmail.com>"
   ```

4. Restart `npm run dev`.
5. Verify without creating a registration:

   ```bash
   npm run email:test -- your-address@gmail.com
   ```

Gmail rejects your normal password; the App Password is required. Brevo, SendGrid, Mailgun, and other providers work with the same variables and their own SMTP host, port, username, password, and verified sender. When you deploy, add the same `SMTP_*` variables to the hosting provider's environment settings.

---

## 3. Run Next.js

```bash
copy .env.example .env.local
npm install
npm run dev
```

In `.env.local`:

```env
NEXT_PUBLIC_N8N_WEBHOOK_URL=http://localhost:5678/webhook/nexus-events

# Optional but recommended for real confirmation emails.
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=your-address@gmail.com
SMTP_PASS=your-16-character-app-password
SMTP_FROM="NEXUS Event OS <your-address@gmail.com>"
```

Open [http://localhost:3000](http://localhost:3000).

The browser posts to the same-origin `/api/n8n` route, which forwards the JSON
to the webhook URL above. This avoids browser CORS errors and lets the app show
n8n's real error (for example, "workflow not active") instead of a generic
network failure.

If the dashboard loads counts, the webhook is working. If it shows an error
banner, publish the workflow, check the URL, and verify the Supabase credential
on every Supabase node.

> Camera scanning requires `localhost` or HTTPS. Manual pass-code entry and quick check-in work without a camera.

---

## 4. Webhook contract

One endpoint accepts three request shapes.

### A. Generic CRUD — all five tables

```json
{
  "table": "events",
  "action": "create",
  "data": {
    "title": "Neon Nights",
    "date": "2026-12-12",
    "location": "Grand Auditorium",
    "capacity": 180
  }
}
```

| Field | Values |
| :--- | :--- |
| `table` | `events`, `participants`, `registrations`, `attendance`, `announcements` |
| `action` | `create`, `read`, `update`, `delete` |
| `id` | required for `update` and `delete` |
| `data` | whitelisted columns for `create` / `update` |

List reads return:

```json
{ "data": [ { "...": "row" } ] }
```

The n8n **Validate Request** node maps each table to its primary key (`event_id`, `participant_id`, etc.). The same four Supabase nodes work for every table.

### B. Student registration

```json
{
  "operation": "register",
  "event_id": "…",
  "participant_id": "…",
  "participant_name": "Maya Santos",
  "participant_email": "maya@campus.edu",
  "event_title": "Neon Nights",
  "event_date": "2026-12-12",
  "event_location": "Grand Auditorium",
  "notes": "Accessibility: front row",
  "app_url": "http://localhost:3000"
}
```

Response includes:

```json
{
  "registration_id": "…",
  "pass_code": "NX-8F2A91C4",
  "status": "confirmed",
  "confirmation": { "…": "event + participant details" },
  "email": {
    "to": "maya@campus.edu",
    "subject": "Your NEXUS pass · Neon Nights",
    "status": "sent"
  },
  "checkin_url": "http://localhost:3000/attendance"
}
```

The `registrations` row is inserted by n8n. Supabase generates the unique `pass_code`. The UI renders it as a QR code with payload `NEXUS:<pass_code>`.

`email.status` is `sent` for real SMTP delivery, `test` when the message went to the Ethereal preview inbox, and `failed` with a `note` when the relay rejected it. The API route only sends when n8n did not already report `sent`, so enabling the n8n node does not create duplicates.

### C. QR check-in

```json
{
  "operation": "checkin",
  "registration_id": "…",
  "pass_code": "NX-8F2A91C4"
}
```

Response:

```json
{
  "attendance_id": "…",
  "registration_id": "…",
  "time_in": "2026-12-12T18:04:12.038Z",
  "already_checked_in": false,
  "participant_name": "Maya Santos",
  "event_title": "Neon Nights"
}
```

Business rules inside n8n:

1. Unknown registration → error returned to the UI.
2. Registration not `confirmed` → rejected.
3. Attendance row already exists → returns the existing check-in with `already_checked_in: true`.
4. Otherwise → create one `attendance` row with `time_in` defaulted by Supabase.

---

## 5. Live demo script (8–10 minutes)

Keep three windows ready: **Next.js**, **n8n Executions**, **Supabase Table Editor**.

1. **Architecture (1 min)** — open `/architecture`. Say: browser `fetch` → n8n webhook → Supabase node → PostgreSQL. Point out there is no Supabase client in Next.js.
2. **Events (1 min)** — create an event. Switch to Supabase and refresh `events`.
3. **Participants (1 min)** — add a student. Show the dashboard/roster counts.
4. **Registrations (2 min)** — register the student. Show the QR pass modal and the email delivery status (`sent`, `test`, or `failed`).
5. **n8n (1 min)** — open Executions and show the same workflow handling the register request. Point out `Create Registration → Build Confirmation`.
6. **Attendance (2 min)** — scan the QR with the camera, or copy the pass code and paste it into the check-in terminal. Show the attendance row in Supabase. Scan again to demonstrate duplicate detection.
7. **Announcements (1 min)** — publish a message for the event. Show it in the list and in `announcements`.
8. **Full CRUD (1 min)** — edit and delete any row; each action is another execution in the same n8n workflow.

Suggested order: **Event → Participant → Registration → Attendance → Announcement**.

---

## 6. Project map

| Path | Role |
| :--- | :--- |
| `app/` | App Router pages: dashboard, events, participants, registrations, attendance, announcements, architecture, error, 404 |
| `components/` | AppShell, UI primitives, pass modal, QR scanner, CRUD hook, toasts, icons |
| `app/api/n8n/route.ts` | Same-origin proxy that forwards requests to n8n, returns clear errors, and delivers registration emails over SMTP |
| `lib/email.ts` | Server-only SMTP transport and the HTML/text confirmation template |
| `lib/n8n.ts` | The only client data layer: `fetch` to `/api/n8n` |
| `lib/types.ts` | Shared row and payload types |
| `supabase/schema.sql` | Five tables, keys, indexes, RLS, `attendance_detail` view |
| `supabase/seed.sql` | Optional demo rows |
| `n8n/nexus-event-os.json` | Importable unified workflow |
| `n8n/generate-workflow.mjs` | Regenerates the workflow JSON (`node n8n/generate-workflow.mjs`) |
| `.env.local` | Production webhook URL for this machine |

Required packages beyond Next.js: `qrcode.react` for pass rendering, `jsqr` for camera scanning, and `nodemailer` for SMTP delivery.

---

## 7. Troubleshooting

| Symptom | Fix |
| :--- | :--- |
| `Missing NEXT_PUBLIC_N8N_WEBHOOK_URL` | Create `.env.local`, add the URL, restart `npm run dev`. |
| `The n8n workflow is not active` | Open the workflow in n8n and click **Publish** (older versions: toggle **Active**). The production webhook only exists while the workflow is published. |
| 404 on webhook | Use the **Production** URL ending in `/webhook/nexus-events`, not the `/workflow/...` editor URL or the Test URL. |
| `Could not reach n8n from the Next.js server` | The URL in `.env.local` is wrong or the n8n instance is offline. |
| CORS error | The app now proxies through `/api/n8n`, so CORS is not required. If you call n8n directly, set the Webhook node's `Allowed Origins = *`. |
| Supabase node credential error | Select the Supabase credential on **every** Supabase node. Host must include `https://`. Use `service_role`. |
| `Invalid table` / `Invalid action` | Send exactly the contract above. Table and action are case-sensitive after validation. |
| Duplicate registration message | The database unique constraint worked. Find the existing pass in the registrations table. |
| Camera does not start | Use `localhost` or HTTPS, allow camera permission, or type the pass code manually. |
| Email says "test inbox" | No SMTP credentials are configured. Add the `SMTP_*` variables to `.env.local` and restart. Run `npm run email:test -- you@example.com` to check the relay. |
| Email says "failed" | Read the note in the pass modal. Gmail needs an App Password; other providers need a verified From address and the right host/port. |
| Email says "prepared" | The n8n email node is disabled and the Next.js SMTP fallback did not run. Check `.env.local` and the dev-server logs. |
| Old Campus Club Hub tables appear | Run the new `schema.sql`; it resets the demo tables and removes the old `clubs` / `members` tables. |
| Delete event removed child rows | Expected `on delete cascade`. Good Q&A talking point. |

---

## 8. Verify the build and architecture rule

Run the production build and lint check:

```bash
npm run build
npm run lint
```

Confirm the Supabase client is not installed:

```bash
npm ls @supabase/supabase-js
```

Search for a Supabase import (PowerShell on Windows):

```powershell
Get-ChildItem app, components, lib -Recurse -File |
  Select-String -Pattern 'from ["'']@supabase'
```

There should be no matches. The architecture page mentions the package name only as explanatory text; it never imports it. The browser knows only the n8n webhook URL.

---

Built for **WS101 Final Project** — Next.js UI, n8n automation, Supabase persistence, QR attendance.
# wsfinal
