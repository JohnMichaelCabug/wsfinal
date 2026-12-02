"use client";

import Link from "next/link";
import { FormEvent, useMemo, useState } from "react";
import {
  ArrowRightIcon,
  CalendarIcon,
  CheckCircleIcon,
  EditIcon,
  MailIcon,
  PlusIcon,
  QrIcon,
  ScanIcon,
  SendIcon,
  TicketIcon,
  TrashIcon,
  UserPlusIcon,
  UsersIcon,
} from "@/components/Icons";
import {
  ArrivalBadge,
  Avatar,
  Banner,
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  IconButton,
  Modal,
  PageHeader,
  SearchInput,
  Select,
  StatCard,
  StatusBadge,
  TableSkeleton,
  TextArea,
  TextInput,
} from "@/components/ui";
import { PassModal } from "@/components/PassModal";
import { useToast } from "@/components/ToastProvider";
import { useCrud } from "@/components/useCrud";
import { registerStudent } from "@/lib/n8n";
import {
  normalizeEmail,
  percent,
  shortDate,
  timeOnly,
} from "@/lib/format";
import {
  REGISTRATION_STATUSES,
  type AttendanceRow,
  type EmailMeta,
  type EventRow,
  type Participant,
  type PassData,
  type RegisterResult,
  type Registration,
  type RegistrationStatus,
} from "@/lib/types";

type RegisterMode = "existing" | "new";

type RegisterForm = {
  event_id: string;
  participant_id: string;
  name: string;
  email: string;
  notes: string;
};

type EditForm = {
  event_id: string;
  participant_id: string;
  status: RegistrationStatus;
  notes: string;
};

function friendlyRegisterError(message: string) {
  if (
    /duplicate|unique|23505|registrations_event_id_participant_id_key/i.test(
      message,
    )
  ) {
    return "This participant is already registered for that event. Their existing QR pass is in the table.";
  }
  return message;
}

export default function RegistrationsPage() {
  const registrations = useCrud<Registration>("registrations");
  const events = useCrud<EventRow>("events");
  const participants = useCrud<Participant>("participants");
  const attendance = useCrud<AttendanceRow>("attendance");
  const { push } = useToast();

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | RegistrationStatus>("all");

  const [registerOpen, setRegisterOpen] = useState(false);
  const [mode, setMode] = useState<RegisterMode>("existing");
  const [registerForm, setRegisterForm] = useState<RegisterForm>({
    event_id: "",
    participant_id: "",
    name: "",
    email: "",
    notes: "",
  });
  const [registerBusy, setRegisterBusy] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);

  const [editing, setEditing] = useState<Registration | null>(null);
  const [editForm, setEditForm] = useState<EditForm>({
    event_id: "",
    participant_id: "",
    status: "confirmed",
    notes: "",
  });
  const [editError, setEditError] = useState<string | null>(null);

  const [deleting, setDeleting] = useState<Registration | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [passOpen, setPassOpen] = useState(false);
  const [passData, setPassData] = useState<PassData | null>(null);
  const [passEmail, setPassEmail] = useState<EmailMeta | null>(null);

  const lookups = useMemo(() => {
    const eventById = new Map(events.rows.map((event) => [event.event_id, event]));
    const participantById = new Map(
      participants.rows.map((participant) => [
        participant.participant_id,
        participant,
      ]),
    );
    const attendanceByRegistration = new Map(
      attendance.rows.map((row) => [row.registration_id, row]),
    );
    return { eventById, participantById, attendanceByRegistration };
  }, [events.rows, participants.rows, attendance.rows]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return [...registrations.rows]
      .filter((registration) => {
        if (statusFilter !== "all" && registration.status !== statusFilter) {
          return false;
        }
        if (!term) return true;
        const participant = lookups.participantById.get(registration.participant_id);
        const event = lookups.eventById.get(registration.event_id);
        return [
          participant?.name,
          participant?.email,
          event?.title,
          registration.pass_code,
        ]
          .join(" ")
          .toLowerCase()
          .includes(term);
      })
      .sort(
        (a, b) =>
          new Date(b.registered_at).getTime() -
          new Date(a.registered_at).getTime(),
      );
  }, [registrations.rows, query, statusFilter, lookups]);

  const confirmed = registrations.rows.filter(
    (registration) => registration.status === "confirmed",
  ).length;
  const attendanceRate = percent(
    attendance.rows.length,
    registrations.rows.length,
  );

  function openRegister() {
    const firstEvent = [...events.rows].sort((a, b) =>
      a.date.localeCompare(b.date),
    )[0];
    setMode(participants.rows.length ? "existing" : "new");
    setRegisterForm({
      event_id: firstEvent?.event_id ?? "",
      participant_id: participants.rows[0]?.participant_id ?? "",
      name: "",
      email: "",
      notes: "",
    });
    setRegisterError(null);
    setRegisterOpen(true);
  }

  async function submitRegistration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRegisterError(null);

    const eventRow = events.rows.find(
      (item) => item.event_id === registerForm.event_id,
    );
    if (!eventRow) {
      setRegisterError("Choose an event for this registration.");
      return;
    }

    let participant: Participant | null = null;

    if (mode === "existing") {
      participant =
        participants.rows.find(
          (item) => item.participant_id === registerForm.participant_id,
        ) ?? null;
      if (!participant) {
        setRegisterError("Choose a participant, or switch to New participant.");
        return;
      }
    } else {
      const name = registerForm.name.trim();
      const email = normalizeEmail(registerForm.email);
      if (!name || !email) {
        setRegisterError("Enter the student's name and email address.");
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setRegisterError("Enter a valid email address.");
        return;
      }

      participant =
        participants.rows.find(
          (item) => normalizeEmail(item.email) === email,
        ) ?? null;

      if (!participant) {
        setRegisterBusy(true);
        try {
          const created = await participants.mutate({
            action: "create",
            data: { name, email },
          });
          participant =
            created[0] ??
            (await participants.refresh()).find(
              (item) => normalizeEmail(item.email) === email,
            ) ??
            null;
          if (!participant) {
            throw new Error("The participant was created but n8n returned no row.");
          }
        } catch (err) {
          setRegisterError(
            err instanceof Error
              ? err.message
              : "Could not create the participant.",
          );
          setRegisterBusy(false);
          return;
        }
      } else {
        push({
          tone: "info",
          title: "Existing participant reused",
          message: `${participant.name} is already on the roster, so their existing record was used.`,
        });
      }
    }

    if (!participant) {
      setRegisterError("A participant record is required before registration.");
      setRegisterBusy(false);
      return;
    }

    setRegisterBusy(true);
    try {
      const result: RegisterResult = await registerStudent({
        event_id: eventRow.event_id,
        participant_id: participant.participant_id,
        participant_name: participant.name,
        participant_email: participant.email,
        event_title: eventRow.title,
        event_date: eventRow.date,
        event_location: eventRow.location,
        notes: registerForm.notes.trim(),
      });

      await Promise.all([registrations.refresh(), attendance.refresh()]);

      const confirmation = result.confirmation;
      const pass: PassData = {
        registration_id:
          result.registration_id ?? confirmation?.registration_id ?? "",
        pass_code: result.pass_code ?? confirmation?.pass_code ?? "",
        participant_name:
          confirmation?.participant_name ?? participant.name,
        participant_email:
          confirmation?.participant_email ?? participant.email,
        event_title: confirmation?.event_title ?? eventRow.title,
        event_date: confirmation?.event_date ?? eventRow.date,
        event_location:
          confirmation?.event_location ?? eventRow.location,
        status: result.status ?? confirmation?.status ?? "confirmed",
        checked_in_at: null,
      };

      if (!pass.registration_id || !pass.pass_code) {
        throw new Error(
          "The registration was created but the n8n confirmation is missing its pass code. Check the workflow's Build Confirmation node.",
        );
      }

      setPassData(pass);
      setPassEmail(result.email ?? null);
      setRegisterOpen(false);
      setPassOpen(true);
      push({
        tone: "success",
        title: "Student registered",
        message:
          result.email?.status === "sent"
            ? `Pass ${pass.pass_code} generated. Confirmation emailed to ${pass.participant_email}.`
            : result.email?.status === "test"
              ? `Pass ${pass.pass_code} generated. Email captured in the SMTP test inbox.`
              : `Pass ${pass.pass_code} generated by n8n. Confirmation is ready.`,
      });
    } catch (err) {
      setRegisterError(
        friendlyRegisterError(
          err instanceof Error ? err.message : "Registration failed.",
        ),
      );
    } finally {
      setRegisterBusy(false);
    }
  }

  function openEdit(registration: Registration) {
    setEditing(registration);
    setEditForm({
      event_id: registration.event_id,
      participant_id: registration.participant_id,
      status: (REGISTRATION_STATUSES.includes(
        registration.status as RegistrationStatus,
      )
        ? registration.status
        : "confirmed") as RegistrationStatus,
      notes: registration.notes ?? "",
    });
    setEditError(null);
  }

  async function submitEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    setEditError(null);

    try {
      await registrations.mutate({
        action: "update",
        id: editing.registration_id,
        data: {
          event_id: editForm.event_id,
          participant_id: editForm.participant_id,
          status: editForm.status,
          notes: editForm.notes.trim(),
        },
      });
      push({
        tone: "success",
        title: "Registration updated",
        message: "The pass remains valid; its code was not changed.",
      });
      setEditing(null);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : "Could not update the registration.",
      );
    }
  }

  function openPass(registration: Registration) {
    const participant = lookups.participantById.get(registration.participant_id);
    const event = lookups.eventById.get(registration.event_id);
    const attendanceRow = lookups.attendanceByRegistration.get(
      registration.registration_id,
    );

    if (!participant || !event) {
      push({
        tone: "error",
        title: "Pass unavailable",
        message: "The related participant or event could not be found.",
      });
      return;
    }

    setPassData({
      registration_id: registration.registration_id,
      pass_code: registration.pass_code,
      participant_name: participant.name,
      participant_email: participant.email,
      event_title: event.title,
      event_date: event.date,
      event_location: event.location,
      status: registration.status,
      checked_in_at: attendanceRow?.time_in ?? null,
    });
    setPassEmail(null);
    setPassOpen(true);
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await registrations.mutate({
        action: "delete",
        id: deleting.registration_id,
      });
      await attendance.refresh().catch(() => []);
      push({
        tone: "success",
        title: "Registration deleted",
        message: "The QR pass is no longer valid and any attendance row was removed.",
      });
      setDeleting(null);
    } catch (err) {
      push({
        tone: "error",
        title: "Delete failed",
        message: err instanceof Error ? err.message : "The registration was not deleted.",
      });
    } finally {
      setDeleteBusy(false);
    }
  }

  const canRegister = events.rows.length > 0;
  const selectedEvent = events.rows.find(
    (event) => event.event_id === registerForm.event_id,
  );

  return (
    <div>
      <PageHeader
        eyebrow="Access passes"
        title="Registrations"
        description="Register a student and n8n creates the row, generates the confirmation, prepares the email, and returns the QR pass code. Every pass is unique and scannable at the door."
        action={
          <>
            <Link href="/attendance" className="btn btn-secondary">
              <ScanIcon size={15} />
              Check-in desk
            </Link>
            <Button onClick={openRegister} disabled={!canRegister}>
              <PlusIcon size={16} />
              Register student
            </Button>
          </>
        }
      />

      <div className="stat-grid mb-4">
        <StatCard
          label="Registrations"
          value={registrations.loading ? "—" : registrations.rows.length}
          icon={<TicketIcon size={17} />}
          foot="All event passes"
          delay={0}
        />
        <StatCard
          label="Confirmed"
          value={registrations.loading ? "—" : confirmed}
          icon={<CheckCircleIcon size={17} />}
          foot="Valid for check-in"
          delay={60}
        />
        <StatCard
          label="Checked in"
          value={attendance.loading ? "—" : attendance.rows.length}
          icon={<QrIcon size={17} />}
          foot="Attendance table rows"
          delay={120}
        />
        <StatCard
          label="Arrival rate"
          value={registrations.loading || attendance.loading ? "—" : `${attendanceRate}%`}
          icon={<ScanIcon size={17} />}
          foot={`${attendance.rows.length} of ${registrations.rows.length}`}
          delay={180}
        />
      </div>

      {registrations.error ? (
        <div className="mb-4">
          <Banner tone="error">{registrations.error}</Banner>
        </div>
      ) : null}
      {!canRegister && !events.loading && !events.error ? (
        <div className="mb-4">
          <Banner tone="info">
            Create an event first. Then you can register students and generate QR passes.
          </Banner>
        </div>
      ) : null}
      {!participants.loading &&
      !participants.error &&
      participants.rows.length === 0 &&
      canRegister ? (
        <div className="mb-4">
          <Banner tone="info">
            The roster is empty, but you can create a new participant directly inside the registration form.
          </Banner>
        </div>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search student, event, pass code..."
            className="max-w-sm"
          />
          <div className="segmented" role="group" aria-label="Filter by status">
            {(["all", ...REGISTRATION_STATUSES] as const).map((status) => (
              <button
                key={status}
                type="button"
                className={statusFilter === status ? "active" : undefined}
                onClick={() => setStatusFilter(status)}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
        <span className="chip">
          <TicketIcon size={12} />
          {filtered.length} {filtered.length === 1 ? "pass" : "passes"}
        </span>
      </div>

      {registrations.loading ? (
        <TableSkeleton rows={6} />
      ) : filtered.length ? (
        <div className="table-shell">
          <div className="table-scroll">
            <table className="data-table" style={{ minWidth: "1000px" }}>
              <thead>
                <tr>
                  <th>Participant</th>
                  <th>Event</th>
                  <th>QR pass</th>
                  <th>Status</th>
                  <th>Door</th>
                  <th>Registered</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((registration) => {
                  const participant = lookups.participantById.get(
                    registration.participant_id,
                  );
                  const event = lookups.eventById.get(registration.event_id);
                  const attendanceRow = lookups.attendanceByRegistration.get(
                    registration.registration_id,
                  );

                  return (
                    <tr key={registration.registration_id}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={participant?.name ?? "Unknown"} />
                          <div>
                            <p className="cell-title">
                              {participant?.name ?? "Unknown participant"}
                            </p>
                            <p className="cell-sub">{participant?.email ?? "No email"}</p>
                          </div>
                        </div>
                      </td>
                      <td>
                        <p className="cell-title">{event?.title ?? "Unknown event"}</p>
                        <p className="cell-sub">
                          {event ? shortDate(event.date) : "—"}
                          {event?.location ? ` · ${event.location}` : ""}
                        </p>
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => openPass(registration)}
                          className="group inline-flex items-center gap-2 rounded-lg border border-[rgba(200,255,61,0.16)] bg-[rgba(200,255,61,0.05)] px-2.5 py-1.5 transition hover:border-[rgba(200,255,61,0.36)] hover:bg-[rgba(200,255,61,0.09)]"
                          title="Open QR pass"
                        >
                          <QrIcon size={13} className="text-[var(--neon)]" />
                          <span className="pass-code text-[#d7e8bd] group-hover:text-[var(--neon)]">
                            {registration.pass_code || "NO CODE"}
                          </span>
                        </button>
                      </td>
                      <td>
                        <StatusBadge status={registration.status} />
                      </td>
                      <td>
                        <ArrivalBadge time={attendanceRow?.time_in} />
                        {attendanceRow ? (
                          <p className="cell-sub mt-1">{timeOnly(attendanceRow.time_in)}</p>
                        ) : null}
                      </td>
                      <td>
                        <p>{shortDate(registration.registered_at)}</p>
                        <p className="cell-sub font-mono">
                          {registration.registration_id.slice(0, 8).toUpperCase()}
                        </p>
                      </td>
                      <td>
                        <div className="table-actions justify-end">
                          <IconButton
                            label={`Show QR pass for ${participant?.name ?? "participant"}`}
                            onClick={() => openPass(registration)}
                          >
                            <QrIcon size={14} />
                          </IconButton>
                          <IconButton
                            label="Edit registration"
                            onClick={() => openEdit(registration)}
                          >
                            <EditIcon size={14} />
                          </IconButton>
                          <IconButton
                            label="Delete registration"
                            tone="danger"
                            onClick={() => setDeleting(registration)}
                          >
                            <TrashIcon size={14} />
                          </IconButton>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <EmptyState
          title={
            query || statusFilter !== "all"
              ? "No registrations match those filters"
              : "No passes issued yet"
          }
          icon={<TicketIcon size={22} />}
          action={
            <Button onClick={openRegister} size="sm" disabled={!canRegister}>
              <UserPlusIcon size={14} />
              Register a student
            </Button>
          }
        >
          The registration form calls the n8n register operation, which writes the row,
          builds the confirmation, and returns the QR pass code.
        </EmptyState>
      )}

      <div className="mt-4 grid gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.015] px-4 py-3 text-[0.62rem] text-[#66766a] sm:grid-cols-3">
        <span className="inline-flex items-center gap-2">
          <UsersIcon size={13} className="text-[var(--neon)]" />
          Participant + event → registration
        </span>
        <span className="inline-flex items-center gap-2">
          <SendIcon size={13} className="text-[var(--neon)]" />
          n8n builds pass + SMTP email
        </span>
        <span className="inline-flex items-center gap-2 sm:justify-end">
          <QrIcon size={13} className="text-[var(--neon)]" />
          QR pass ready for the door
        </span>
      </div>

      <Modal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title="Register a student"
        eyebrow="n8n registration flow"
        description="This one action creates the registration, generates a unique pass code, and prepares the confirmation email inside n8n."
        onSubmit={submitRegistration}
        submitLabel="Generate pass"
        busy={registerBusy}
        error={registerError}
      >
        <div className="grid gap-3.5">
          <div>
            <p className="field-label mb-1.5">Participant source</p>
            <div className="segmented w-full" role="group" aria-label="Participant source">
              <button
                type="button"
                className={mode === "existing" ? "active flex-1" : "flex-1"}
                onClick={() => setMode("existing")}
              >
                Existing participant
              </button>
              <button
                type="button"
                className={mode === "new" ? "active flex-1" : "flex-1"}
                onClick={() => setMode("new")}
              >
                New participant
              </button>
            </div>
          </div>

          <Field label="Event">
            <Select
              required
              value={registerForm.event_id}
              onChange={(event) =>
                setRegisterForm((current) => ({
                  ...current,
                  event_id: event.target.value,
                }))
              }
            >
              <option value="">Choose an event</option>
              {[...events.rows]
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((event) => (
                  <option key={event.event_id} value={event.event_id}>
                    {event.title} — {shortDate(event.date)}
                  </option>
                ))}
            </Select>
          </Field>

          {selectedEvent ? (
            <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-xl border border-[rgba(200,255,61,0.12)] bg-[rgba(200,255,61,0.03)] px-3 py-2 text-[0.66rem] text-[#8fa492]">
              <span className="inline-flex items-center gap-1.5">
                <CalendarIcon size={12} />
                {shortDate(selectedEvent.date)}
              </span>
              <span>{selectedEvent.location}</span>
              <span className="ml-auto font-mono text-[#b6c8a7]">
                {selectedEvent.capacity || 100} seats
              </span>
            </div>
          ) : null}

          {mode === "existing" ? (
            <Field
              label="Participant"
              hint={`${participants.rows.length} on roster`}
            >
              <Select
                required
                value={registerForm.participant_id}
                onChange={(event) =>
                  setRegisterForm((current) => ({
                    ...current,
                    participant_id: event.target.value,
                  }))
                }
              >
                <option value="">Choose a participant</option>
                {[...participants.rows]
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((participant) => (
                    <option
                      key={participant.participant_id}
                      value={participant.participant_id}
                    >
                      {participant.name} — {participant.email}
                    </option>
                  ))}
              </Select>
            </Field>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="Student name">
                <TextInput
                  required
                  value={registerForm.name}
                  onChange={(event) =>
                    setRegisterForm((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  placeholder="Maya Santos"
                />
              </Field>
              <Field label="Email" hint="confirmation destination">
                <TextInput
                  required
                  type="email"
                  value={registerForm.email}
                  onChange={(event) =>
                    setRegisterForm((current) => ({
                      ...current,
                      email: event.target.value,
                    }))
                  }
                  placeholder="maya@campus.edu"
                />
              </Field>
              <p className="text-[0.65rem] leading-relaxed text-[#748679] sm:col-span-2">
                If this email is already on the roster, NEXUS reuses that participant instead of
                creating a duplicate.
              </p>
            </div>
          )}

          <Field label="Notes" hint="optional">
            <TextArea
              value={registerForm.notes}
              onChange={(event) =>
                setRegisterForm((current) => ({
                  ...current,
                  notes: event.target.value,
                }))
              }
              placeholder="Accessibility needs, dietary notes, or anything the organizers should know."
            />
          </Field>

          <div className="rounded-xl border border-[rgba(200,255,61,0.13)] bg-[rgba(200,255,61,0.035)] p-3">
            <div className="flex items-center gap-2">
              <span className="grid h-6 w-6 place-items-center rounded-md bg-[rgba(200,255,61,0.1)] text-[var(--neon)]">
                <SendIcon size={13} />
              </span>
              <p className="text-[0.72rem] font-medium text-[#cfdfca]">
                n8n automation
              </p>
            </div>
            <p className="mt-1.5 text-[0.65rem] leading-relaxed text-[#839687]">
              Webhook → validate → create registration → build confirmation → SMTP delivery →
              JSON response. Add SMTP_HOST, SMTP_USER, and SMTP_PASS to .env.local for real
              inbox delivery; without them the server uses a preview test inbox.
            </p>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Edit registration"
        eyebrow="Update registration"
        description="Changing the event or participant rewrites the relationship through n8n. The QR pass code stays stable."
        onSubmit={submitEdit}
        submitLabel="Save changes"
        busy={registrations.saving}
        error={editError}
      >
        <div className="grid gap-3.5">
          <Field label="Event">
            <Select
              required
              value={editForm.event_id}
              onChange={(event) =>
                setEditForm((current) => ({
                  ...current,
                  event_id: event.target.value,
                }))
              }
            >
              {events.rows.map((event) => (
                <option key={event.event_id} value={event.event_id}>
                  {event.title} — {shortDate(event.date)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Participant">
            <Select
              required
              value={editForm.participant_id}
              onChange={(event) =>
                setEditForm((current) => ({
                  ...current,
                  participant_id: event.target.value,
                }))
              }
            >
              {participants.rows.map((participant) => (
                <option
                  key={participant.participant_id}
                  value={participant.participant_id}
                >
                  {participant.name} — {participant.email}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status">
            <Select
              value={editForm.status}
              onChange={(event) =>
                setEditForm((current) => ({
                  ...current,
                  status: event.target.value as RegistrationStatus,
                }))
              }
            >
              {REGISTRATION_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Notes">
            <TextArea
              value={editForm.notes}
              onChange={(event) =>
                setEditForm((current) => ({
                  ...current,
                  notes: event.target.value,
                }))
              }
            />
          </Field>
          <div className="flex items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5 text-[0.65rem] text-[#7d8f81]">
            <MailIcon size={13} className="text-[var(--neon)]" />
            Pass code is generated once by Supabase and cannot be changed here.
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
        busy={deleteBusy}
        title="Delete this registration?"
        description={
          deleting
            ? `The pass ${deleting.pass_code} will be invalidated. Any attendance row attached to it will also be deleted by Supabase.`
            : ""
        }
      />

      <PassModal
        open={passOpen}
        pass={passData}
        email={passEmail}
        onClose={() => {
          setPassOpen(false);
          setPassEmail(null);
        }}
        onCopy={() =>
          push({
            tone: "success",
            title: "Pass code copied",
            message: "Paste it into the check-in desk if you are not scanning the QR.",
          })
        }
      />

      <div className="mt-2 flex items-center justify-end">
        <Link href="/attendance" className="link-arrow text-[0.62rem]">
          Take me to the check-in desk <ArrowRightIcon size={12} />
        </Link>
      </div>
    </div>
  );
}
