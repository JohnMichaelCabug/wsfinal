import Link from "next/link";
import {
  ArrowRightIcon,
  CalendarIcon,
  CheckCircleIcon,
  CodeIcon,
  DatabaseIcon,
  MailIcon,
  MegaphoneIcon,
  NetworkIcon,
  QrIcon,
  SendIcon,
  ServerIcon,
  ShieldIcon,
  TicketIcon,
  UsersIcon,
} from "@/components/Icons";
import { Banner, CopyButton, PageHeader, Panel } from "@/components/ui";

const endpoint =
  process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL ??
  "http://localhost:5678/webhook/nexus-events";

const crudExample = `{
  "table": "events",
  "action": "create",
  "data": {
    "title": "Neon Nights",
    "date": "2026-12-12",
    "location": "Grand Auditorium",
    "capacity": 180
  }
}`;

const registerExample = `{
  "operation": "register",
  "event_id": "…",
  "participant_id": "…",
  "participant_name": "Maya Santos",
  "participant_email": "maya@campus.edu",
  "event_title": "Neon Nights",
  "event_date": "2026-12-12",
  "event_location": "Grand Auditorium",
  "app_url": "http://localhost:3000"
}`;

const checkinExample = `{
  "operation": "checkin",
  "registration_id": "…",
  "pass_code": "NX-8F2A91C4"
}`;

const schemaRows = [
  {
    table: "events",
    key: "event_id",
    fields: "title, date, location, description, capacity, created_at",
    relation: "Parent of registrations + announcements",
  },
  {
    table: "participants",
    key: "participant_id",
    fields: "name, email, created_at",
    relation: "Parent of registrations",
  },
  {
    table: "registrations",
    key: "registration_id",
    fields: "event_id, participant_id, pass_code, status, notes, registered_at",
    relation: "FK → events, participants",
  },
  {
    table: "attendance",
    key: "attendance_id",
    fields: "registration_id, time_in",
    relation: "One row per checked-in registration",
  },
  {
    table: "announcements",
    key: "announcement_id",
    fields: "event_id, message, created_at",
    relation: "FK → events",
  },
];

const workflowNodes = [
  {
    name: "Webhook",
    type: "Trigger",
    copy: "Receives JSON at /webhook/nexus-events from the Next.js API proxy.",
  },
  {
    name: "Validate Request",
    type: "Code",
    copy: "Reads the body, validates the table and action, whitelists columns, and resolves primary keys.",
  },
  {
    name: "Operation Switch",
    type: "Switch",
    copy: "Routes generic CRUD, student registration, and QR check-in into separate branches.",
  },
  {
    name: "CRUD Switch",
    type: "Switch",
    copy: "Sends read, create, update, and delete requests to the matching Supabase nodes.",
  },
  {
    name: "Supabase Read / Create / Update / Delete",
    type: "Supabase",
    copy: "Uses the service-role credential. The table and primary key are taken from the validated request.",
  },
  {
    name: "Create Registration → Build Confirmation",
    type: "Supabase + Code",
    copy: "Creates the registration, reads the generated pass_code, and builds the confirmation and email HTML.",
  },
  {
    name: "Send Registration Email",
    type: "Send Email + SMTP",
    copy: "n8n can send it with its SMTP credential. If the node stays disabled, the Next.js API route delivers the same message over SMTP.",
  },
  {
    name: "Get Registration → Verify Pass",
    type: "Supabase + Code",
    copy: "Looks up the scanned registration, rejects unknown or non-confirmed passes, and checks the status.",
  },
  {
    name: "Get Attendance → Decision",
    type: "Supabase + Code",
    copy: "Returns the existing check-in for duplicate scans, otherwise creates a new attendance row.",
  },
];

export default function ArchitecturePage() {
  return (
    <div>
      <PageHeader
        eyebrow="System design"
        title="Architecture"
        description="NEXUS Event OS is a three-tier system: a Next.js interface, one unified n8n workflow, and a five-table Supabase database. Every read and write crosses the webhook boundary."
        action={
          <>
            <Link href="/" className="btn btn-secondary">
              <ServerIcon size={15} />
              Open dashboard
            </Link>
            <Link href="/registrations" className="btn btn-primary">
              <TicketIcon size={15} />
              Try a registration
            </Link>
          </>
        }
      />

      <div className="mb-4">
        <Banner tone="info" icon={false}>
          <span className="inline-flex flex-wrap items-center gap-2">
            <ShieldIcon size={15} className="text-[var(--neon)]" />
            <strong className="text-[#e2f0c8]">The one rule:</strong>
            <span>
              Next.js never imports a Supabase client. No{" "}
              <code className="inline-code">@supabase/supabase-js</code>, no
              service key, no direct database calls. All CRUD is{" "}
              <code className="inline-code">fetch()</code> through the{" "}
              <code className="inline-code">/api/n8n</code> proxy to n8n.
            </span>
          </span>
        </Banner>
      </div>

      <Panel className="mb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="section-label">Required data flow</span>
            <h2 className="mt-1 text-xl font-semibold tracking-[-0.035em]">
              Browser → API route → webhook → database
            </h2>
          </div>
          <span className="chip neon">
            <span className="status-dot" />
            single workflow
          </span>
        </div>

        <div className="flow-diagram mt-5">
          <div className="flow-node">
            <span className="stat-icon">
              <CodeIcon size={18} />
            </span>
            <h4>Next.js frontend</h4>
            <p>
              App Router pages call <code className="inline-code">lib/n8n.ts</code>{" "}
              with <code className="inline-code">fetch(&quot;/api/n8n&quot;)</code>.
              The same-origin route forwards the JSON to n8n, so the browser
              never deals with CORS.
            </p>
          </div>
          <div className="flow-arrow">
            <ArrowRightIcon size={24} />
          </div>
          <div className="flow-node">
            <span className="stat-icon">
              <NetworkIcon size={18} />
            </span>
            <h4>n8n workflow</h4>
            <p>
              One active workflow validates the request, routes it by operation,
              writes to Supabase, builds the registration confirmation, and
              handles duplicate check-ins.
            </p>
          </div>
          <div className="flow-arrow">
            <ArrowRightIcon size={24} />
          </div>
          <div className="flow-node">
            <span className="stat-icon">
              <DatabaseIcon size={18} />
            </span>
            <h4>Supabase PostgreSQL</h4>
            <p>
              Five related tables with foreign keys, unique pass codes, and
              cascade rules. The service role is used only inside the n8n
              credential.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-[rgba(200,255,61,0.13)] bg-[rgba(200,255,61,0.035)] px-3 py-2.5">
          <span className="font-mono text-[0.58rem] uppercase tracking-[0.1em] text-[#8aa07e]">
            Upstream webhook
          </span>
          <code className="min-w-0 flex-1 truncate font-mono text-[0.68rem] text-[#d6e8bd]">
            {endpoint}
          </code>
          <CopyButton value={endpoint} label="Copy URL" />
        </div>
        <p className="mt-2 text-[0.66rem] leading-relaxed text-[#748679]">
          The browser posts to <code className="inline-code">/api/n8n</code> on
          this Next.js origin. That route forwards the same JSON to the upstream
          webhook, so the URL above never needs browser CORS.
        </p>
      </Panel>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Panel hover>
          <span className="stat-icon mb-3">
            <ServerIcon size={18} />
          </span>
          <h3 className="panel-title">1. Presentation</h3>
          <p className="mt-2 text-[0.75rem] leading-relaxed text-[#8a9c8d]">
            Events, participants, registrations, attendance, and announcements
            each have a full CRUD screen. The QR pass is generated as{" "}
            <code className="inline-code">NEXUS:&lt;pass_code&gt;</code>.
          </p>
        </Panel>
        <Panel hover>
          <span className="stat-icon mb-3">
            <NetworkIcon size={18} />
          </span>
          <h3 className="panel-title">2. Automation</h3>
          <p className="mt-2 text-[0.75rem] leading-relaxed text-[#8a9c8d]">
            The same webhook accepts generic table CRUD plus two named
            operations. Registration and check-in get extra logic without a
            second workflow.
          </p>
        </Panel>
        <Panel hover>
          <span className="stat-icon mb-3">
            <DatabaseIcon size={18} />
          </span>
          <h3 className="panel-title">3. Persistence</h3>
          <p className="mt-2 text-[0.75rem] leading-relaxed text-[#8a9c8d]">
            Supabase generates UUID primary keys and unique pass codes. Foreign
            keys keep registrations, attendance, and announcements consistent.
          </p>
        </Panel>
      </div>

      <Panel className="mb-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="section-label">Webhook contract</span>
            <h2 className="mt-1 text-xl font-semibold tracking-[-0.035em]">
              Three request shapes, one endpoint
            </h2>
            <p className="mt-1 max-w-2xl text-[0.74rem] leading-relaxed text-[#849688]">
              Generic CRUD covers all five tables. The named operations add the
              registration email and QR check-in business rules.
            </p>
          </div>
          <span className="chip">
            <CodeIcon size={12} />
            JSON body
          </span>
        </div>

        <div className="mt-4 grid gap-3 lg:grid-cols-3">
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-[0.72rem] font-medium text-[#c5d3c7]">
                CRUD · all tables
              </p>
              <span className="badge badge-neon">4 actions</span>
            </div>
            <pre className="code-block">{crudExample}</pre>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-[0.72rem] font-medium text-[#c5d3c7]">
                Register · pass + email
              </p>
              <span className="badge badge-mint">operation</span>
            </div>
            <pre className="code-block">{registerExample}</pre>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-[0.72rem] font-medium text-[#c5d3c7]">
                Check in · QR scan
              </p>
              <span className="badge badge-amber">operation</span>
            </div>
            <pre className="code-block">{checkinExample}</pre>
          </div>
        </div>

        <div className="mt-3 grid gap-2 text-[0.66rem] leading-relaxed text-[#748679] sm:grid-cols-3">
          <p>
            <span className="font-mono text-[#b9ceb2]">table</span> — events,
            participants, registrations, attendance, announcements
          </p>
          <p>
            <span className="font-mono text-[#b9ceb2]">action</span> — create,
            read, update, delete; update/delete require{" "}
            <span className="font-mono text-[#b9ceb2]">id</span>
          </p>
          <p>
            <span className="font-mono text-[#b9ceb2]">response</span> — the
            inserted/read row, or{" "}
            <span className="font-mono text-[#b9ceb2]">{`{ data: [...] }`}</span>{" "}
            for list reads
          </p>
        </div>
      </Panel>

      <Panel className="mb-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="section-label">Database</span>
            <h2 className="mt-1 text-xl font-semibold tracking-[-0.035em]">
              Five required tables
            </h2>
            <p className="mt-1 max-w-2xl text-[0.74rem] leading-relaxed text-[#849688]">
              Exactly the five tables in the project brief, plus operational
              columns like status, capacity, notes, and timestamps.
            </p>
          </div>
          <Link href="/events" className="link-arrow text-[0.62rem]">
            Inspect live rows <ArrowRightIcon size={12} />
          </Link>
        </div>

        <div className="table-shell mt-4">
          <div className="table-scroll">
            <table className="data-table" style={{ minWidth: "840px" }}>
              <thead>
                <tr>
                  <th>Table</th>
                  <th>Primary key</th>
                  <th>Columns</th>
                  <th>Relationship</th>
                </tr>
              </thead>
              <tbody>
                {schemaRows.map((row) => (
                  <tr key={row.table}>
                    <td>
                      <span className="inline-flex items-center gap-2">
                        <DatabaseIcon
                          size={13}
                          className="text-[var(--neon)]"
                        />
                        <span className="font-mono text-[0.72rem] text-[#dfeadf]">
                          {row.table}
                        </span>
                      </span>
                    </td>
                    <td>
                      <span className="badge badge-neon">{row.key}</span>
                    </td>
                    <td className="max-w-[26rem] text-[0.7rem] text-[#8fa294]">
                      {row.fields}
                    </td>
                    <td className="text-[0.7rem] text-[#8fa294]">
                      {row.relation}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mt-3 grid gap-2 text-[0.66rem] leading-relaxed text-[#748679] md:grid-cols-3">
          <p className="inline-flex items-start gap-2">
            <CheckCircleIcon
              size={13}
              className="mt-0.5 shrink-0 text-[var(--neon)]"
            />
            <span>
              <span className="font-mono text-[#b9ceb2]">pass_code</span> is
              unique and generated by a database default.
            </span>
          </p>
          <p className="inline-flex items-start gap-2">
            <CheckCircleIcon
              size={13}
              className="mt-0.5 shrink-0 text-[var(--neon)]"
            />
            <span>
              <span className="font-mono text-[#b9ceb2]">
                unique (event_id, participant_id)
              </span>{" "}
              blocks duplicate registrations.
            </span>
          </p>
          <p className="inline-flex items-start gap-2">
            <CheckCircleIcon
              size={13}
              className="mt-0.5 shrink-0 text-[var(--neon)]"
            />
            <span>
              <span className="font-mono text-[#b9ceb2]">on delete cascade</span>{" "}
              keeps child rows tidy during demos.
            </span>
          </p>
        </div>
      </Panel>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Panel>
          <div className="flex items-center gap-2">
            <span className="stat-icon">
              <SendIcon size={17} />
            </span>
            <div>
              <span className="section-label">Registration flow</span>
              <h2 className="mt-0.5 text-lg font-semibold tracking-[-0.03em]">
                Student → pass → inbox
              </h2>
            </div>
          </div>

          <div className="mt-4 grid gap-2">
            {[
              {
                icon: <UsersIcon size={13} />,
                title: "Select or create participant",
                copy: "The form reuses an email already on the roster, then posts event_id + participant_id.",
              },
              {
                icon: <NetworkIcon size={13} />,
                title: "operation: register",
                copy: "n8n validates the payload and inserts one row into registrations.",
              },
              {
                icon: <TicketIcon size={13} />,
                title: "Supabase generates the pass",
                copy: "The database default returns a unique code such as NX-8F2A91C4.",
              },
              {
                icon: <MailIcon size={13} />,
                title: "Build confirmation + email",
                copy: "n8n returns the pass and builds the HTML email; the API route delivers it over SMTP (or a test inbox when credentials are absent).",
              },
            ].map((step) => (
              <div
                key={step.title}
                className="flex gap-2.5 rounded-xl border border-white/[0.055] bg-white/[0.018] p-2.5"
              >
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border border-[rgba(200,255,61,0.16)] bg-[rgba(200,255,61,0.055)] text-[var(--neon)]">
                  {step.icon}
                </span>
                <div>
                  <p className="text-[0.73rem] font-medium text-[#d2dfd3]">
                    {step.title}
                  </p>
                  <p className="mt-0.5 text-[0.65rem] leading-relaxed text-[#7f9183]">
                    {step.copy}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel>
          <div className="flex items-center gap-2">
            <span className="stat-icon">
              <QrIcon size={17} />
            </span>
            <div>
              <span className="section-label">Check-in flow</span>
              <h2 className="mt-0.5 text-lg font-semibold tracking-[-0.03em]">
                Scan → verify → admit
              </h2>
            </div>
          </div>

          <div className="mt-4 grid gap-2">
            {[
              {
                icon: <QrIcon size={13} />,
                title: "Browser scans the pass",
                copy: "jsQR reads NEXUS:<pass_code>; manual entry and quick check-in use the same request.",
              },
              {
                icon: <ShieldIcon size={13} />,
                title: "Validate the registration",
                copy: "n8n looks up the registration and rejects unknown, cancelled, or waitlisted passes.",
              },
              {
                icon: <CalendarIcon size={13} />,
                title: "Duplicate detection",
                copy: "If an attendance row already exists, n8n returns it with already_checked_in: true.",
              },
              {
                icon: <CheckCircleIcon size={13} />,
                title: "Write attendance",
                copy: "A new attendance row is created with time_in defaulted by Supabase, then returned to the desk.",
              },
            ].map((step) => (
              <div
                key={step.title}
                className="flex gap-2.5 rounded-xl border border-white/[0.055] bg-white/[0.018] p-2.5"
              >
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border border-[rgba(88,240,167,0.16)] bg-[rgba(88,240,167,0.055)] text-[var(--mint)]">
                  {step.icon}
                </span>
                <div>
                  <p className="text-[0.73rem] font-medium text-[#d2dfd3]">
                    {step.title}
                  </p>
                  <p className="mt-0.5 text-[0.65rem] leading-relaxed text-[#7f9183]">
                    {step.copy}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <Panel className="mb-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="section-label">Inside n8n</span>
            <h2 className="mt-1 text-xl font-semibold tracking-[-0.035em]">
              One workflow, clearly routed
            </h2>
          </div>
          <span className="chip neon">
            <NetworkIcon size={12} />
            single workflow
          </span>
        </div>

        <div className="mt-4 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          {workflowNodes.map((node) => (
            <div
              key={node.name}
              className="rounded-xl border border-white/[0.06] bg-white/[0.018] p-3 transition hover:border-[rgba(200,255,61,0.18)]"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[0.74rem] font-medium text-[#d4e1d6]">
                  {node.name}
                </p>
                <span className="badge badge-muted">{node.type}</span>
              </div>
              <p className="mt-1.5 text-[0.64rem] leading-relaxed text-[#7c8e80]">
                {node.copy}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-xl border border-[rgba(200,255,61,0.13)] bg-[rgba(200,255,61,0.035)] p-3">
          <p className="font-mono text-[0.58rem] uppercase tracking-[0.1em] text-[#8aa07e]">
            Live demo checklist
          </p>
          <div className="mt-2 grid gap-1.5 text-[0.68rem] leading-relaxed text-[#a9bbab] sm:grid-cols-2">
            <p className="inline-flex gap-2">
              <CheckCircleIcon
                size={12}
                className="mt-0.5 shrink-0 text-[var(--neon)]"
              />
              Create an event, participant, registration, attendance row, and
              announcement in the UI.
            </p>
            <p className="inline-flex gap-2">
              <CheckCircleIcon
                size={12}
                className="mt-0.5 shrink-0 text-[var(--neon)]"
              />
              Open n8n → Executions and show the same webhook executing each
              branch.
            </p>
            <p className="inline-flex gap-2">
              <CheckCircleIcon
                size={12}
                className="mt-0.5 shrink-0 text-[var(--neon)]"
              />
              Open Supabase Table Editor and refresh after a create.
            </p>
            <p className="inline-flex gap-2">
              <CheckCircleIcon
                size={12}
                className="mt-0.5 shrink-0 text-[var(--neon)]"
              />
              Register a student, show the QR pass, then scan or type the code
              at the door.
            </p>
          </div>
        </div>
      </Panel>

      <div className="grid gap-4 md:grid-cols-3">
        <Link href="/registrations" className="glass glass-card panel-pad block">
          <TicketIcon size={18} className="text-[var(--neon)]" />
          <h3 className="mt-3 text-[0.9rem] font-semibold">Registration desk</h3>
          <p className="mt-1 text-[0.68rem] leading-relaxed text-[#7f9183]">
            Create a registration and inspect the generated pass.
          </p>
        </Link>
        <Link href="/attendance" className="glass glass-card panel-pad block">
          <QrIcon size={18} className="text-[var(--mint)]" />
          <h3 className="mt-3 text-[0.9rem] font-semibold">Check-in terminal</h3>
          <p className="mt-1 text-[0.68rem] leading-relaxed text-[#7f9183]">
            Scan a QR pass or use the quick fallback.
          </p>
        </Link>
        <Link href="/announcements" className="glass glass-card panel-pad block">
          <MegaphoneIcon size={18} className="text-[var(--neon)]" />
          <h3 className="mt-3 text-[0.9rem] font-semibold">Broadcast desk</h3>
          <p className="mt-1 text-[0.68rem] leading-relaxed text-[#7f9183]">
            Publish event updates through the same webhook.
          </p>
        </Link>
      </div>
    </div>
  );
}
