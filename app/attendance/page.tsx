"use client";

import Link from "next/link";
import { FormEvent, useMemo, useState } from "react";
import {
  ArrowRightIcon,
  CameraIcon,
  CheckCircleIcon,
  ClockIcon,
  EditIcon,
  QrIcon,
  ScanIcon,
  SearchIcon,
  TicketIcon,
  TrashIcon,
  UsersIcon,
} from "@/components/Icons";
import {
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
  TableSkeleton,
  TextInput,
} from "@/components/ui";
import { QrScanner } from "@/components/QrScanner";
import { useToast } from "@/components/ToastProvider";
import { useCrud } from "@/components/useCrud";
import { checkInStudent } from "@/lib/n8n";
import {
  dateTime,
  localInputValue,
  normalizePassCode,
  percent,
  shortDate,
  timeOnly,
} from "@/lib/format";
import type {
  AttendanceRow,
  CheckInResult,
  EventRow,
  Participant,
  Registration,
} from "@/lib/types";

type CheckInDisplay = {
  participant_name: string;
  event_title: string;
  pass_code: string;
  time_in: string;
  already: boolean;
};

export default function AttendancePage() {
  const attendance = useCrud<AttendanceRow>("attendance");
  const registrations = useCrud<Registration>("registrations");
  const events = useCrud<EventRow>("events");
  const participants = useCrud<Participant>("participants");
  const { push } = useToast();

  const [eventFilter, setEventFilter] = useState("");
  const [query, setQuery] = useState("");
  const [code, setCode] = useState("");
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [checkInBusy, setCheckInBusy] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [lastCheckIn, setLastCheckIn] = useState<CheckInDisplay | null>(null);

  const [editing, setEditing] = useState<AttendanceRow | null>(null);
  const [editTime, setEditTime] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  const [deleting, setDeleting] = useState<AttendanceRow | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const lookups = useMemo(() => {
    const eventById = new Map(events.rows.map((event) => [event.event_id, event]));
    const participantById = new Map(
      participants.rows.map((participant) => [
        participant.participant_id,
        participant,
      ]),
    );
    const registrationById = new Map(
      registrations.rows.map((registration) => [
        registration.registration_id,
        registration,
      ]),
    );
    const attendanceByRegistration = new Map(
      attendance.rows.map((row) => [row.registration_id, row]),
    );
    return {
      eventById,
      participantById,
      registrationById,
      attendanceByRegistration,
    };
  }, [events.rows, participants.rows, registrations.rows, attendance.rows]);

  const scopedRegistrations = useMemo(
    () =>
      registrations.rows.filter((registration) =>
        eventFilter ? registration.event_id === eventFilter : true,
      ),
    [registrations.rows, eventFilter],
  );

  const scopedAttendance = useMemo(() => {
    return attendance.rows.filter((row) => {
      const registration = lookups.registrationById.get(row.registration_id);
      if (!registration) return false;
      if (eventFilter && registration.event_id !== eventFilter) return false;
      return true;
    });
  }, [attendance.rows, eventFilter, lookups]);

  const expected = scopedRegistrations.filter(
    (registration) => registration.status === "confirmed",
  ).length;
  const checkedIn = scopedAttendance.length;
  const remaining = Math.max(0, expected - checkedIn);
  const rate = percent(checkedIn, expected);

  const expectedGuests = useMemo(() => {
    return scopedRegistrations
      .filter(
        (registration) =>
          registration.status === "confirmed" &&
          !lookups.attendanceByRegistration.has(registration.registration_id),
      )
      .map((registration) => {
        const participant = lookups.participantById.get(registration.participant_id);
        const event = lookups.eventById.get(registration.event_id);
        return { registration, participant, event };
      })
      .filter(({ participant }) => participant)
      .sort((a, b) => (a.participant?.name ?? "").localeCompare(b.participant?.name ?? ""))
      .slice(0, 6);
  }, [scopedRegistrations, lookups]);

  const filteredAttendance = useMemo(() => {
    const term = query.trim().toLowerCase();
    return [...scopedAttendance]
      .map((row) => {
        const registration = lookups.registrationById.get(row.registration_id);
        const participant = registration
          ? lookups.participantById.get(registration.participant_id)
          : undefined;
        const event = registration
          ? lookups.eventById.get(registration.event_id)
          : undefined;
        return { row, registration, participant, event };
      })
      .filter(({ participant, event, registration }) => {
        if (!term) return true;
        return [participant?.name, participant?.email, event?.title, registration?.pass_code]
          .join(" ")
          .toLowerCase()
          .includes(term);
      })
      .sort(
        (a, b) =>
          new Date(b.row.time_in).getTime() - new Date(a.row.time_in).getTime(),
      );
  }, [scopedAttendance, query, lookups]);

  function describeCheckIn(
    result: CheckInResult,
    registration: Registration,
    participant: Participant | undefined,
    event: EventRow | undefined,
    already: boolean,
  ): CheckInDisplay {
    return {
      participant_name:
        result.participant_name ||
        participant?.name ||
        "Participant",
      event_title:
        result.event_title || event?.title || "Event",
      pass_code:
        result.pass_code || registration.pass_code,
      time_in: result.time_in,
      already,
    };
  }

  async function processCode(rawCode: string) {
    setInlineError(null);
    const normalized = normalizePassCode(rawCode);

    if (!normalized) {
      setInlineError("Enter a pass code or scan a QR pass.");
      return;
    }

    const registration =
      registrations.rows.find(
        (item) =>
          item.pass_code?.toUpperCase() === normalized ||
          item.registration_id.toUpperCase() === normalized,
      ) ?? null;

    if (!registration) {
      setInlineError(
        `No registration matches "${normalized}". Check the code and try again.`,
      );
      return;
    }

    const participant = lookups.participantById.get(registration.participant_id);
    const event = lookups.eventById.get(registration.event_id);

    if (eventFilter && registration.event_id !== eventFilter) {
      setInlineError(
        `This pass belongs to ${event?.title ?? "another event"}. Clear the event filter or switch to that event.`,
      );
      return;
    }

    if (registration.status !== "confirmed") {
      setInlineError(
        `This registration is ${registration.status}. Only confirmed passes can check in.`,
      );
      return;
    }

    const existing = lookups.attendanceByRegistration.get(
      registration.registration_id,
    );
    if (existing) {
      setLastCheckIn({
        participant_name: participant?.name ?? "Participant",
        event_title: event?.title ?? "Event",
        pass_code: registration.pass_code,
        time_in: existing.time_in,
        already: true,
      });
      push({
        tone: "info",
        title: "Already checked in",
        message: `${participant?.name ?? "This participant"} arrived at ${timeOnly(existing.time_in)}.`,
      });
      setCode("");
      return;
    }

    setCheckInBusy(true);
    try {
      const result = await checkInStudent({
        registration_id: registration.registration_id,
        pass_code: registration.pass_code,
        participant_name: participant?.name,
        participant_email: participant?.email,
        event_title: event?.title,
        event_date: event?.date,
        event_location: event?.location,
      });

      const display = describeCheckIn(
        result,
        registration,
        participant,
        event,
        Boolean(result.already_checked_in),
      );
      setLastCheckIn(display);
      setCode("");
      await attendance.refresh();

      if (result.already_checked_in) {
        push({
          tone: "info",
          title: "Already checked in",
          message: `${display.participant_name} was scanned earlier at ${timeOnly(display.time_in)}.`,
        });
      } else {
        push({
          tone: "success",
          title: "Check-in confirmed",
          message: `${display.participant_name} is in for ${display.event_title}.`,
        });
      }
    } catch (err) {
      setInlineError(
        err instanceof Error ? err.message : "The check-in request failed.",
      );
    } finally {
      setCheckInBusy(false);
    }
  }

  async function quickCheckIn(registration: Registration) {
    await processCode(registration.pass_code);
  }

  function openEdit(row: AttendanceRow) {
    setEditing(row);
    setEditTime(localInputValue(row.time_in));
    setEditError(null);
  }

  async function submitEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    setEditError(null);

    if (!editTime) {
      setEditError("Choose a check-in date and time.");
      return;
    }

    try {
      await attendance.mutate({
        action: "update",
        id: editing.attendance_id,
        data: { time_in: new Date(editTime).toISOString() },
      });
      push({
        tone: "success",
        title: "Attendance updated",
        message: "The corrected check-in time was saved through n8n.",
      });
      setEditing(null);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : "Could not update attendance.",
      );
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await attendance.mutate({
        action: "delete",
        id: deleting.attendance_id,
      });
      push({
        tone: "success",
        title: "Attendance removed",
        message: "The participant can be checked in again with the same QR pass.",
      });
      setDeleting(null);
    } catch (err) {
      push({
        tone: "error",
        title: "Delete failed",
        message: err instanceof Error ? err.message : "The attendance row was not deleted.",
      });
    } finally {
      setDeleteBusy(false);
    }
  }

  const editingContext = editing
    ? (() => {
        const registration = lookups.registrationById.get(editing.registration_id);
        const participant = registration
          ? lookups.participantById.get(registration.participant_id)
          : undefined;
        const event = registration
          ? lookups.eventById.get(registration.event_id)
          : undefined;
        return { registration, participant, event };
      })()
    : null;

  return (
    <div>
      <PageHeader
        eyebrow="Door operations"
        title="Attendance"
        description="Scan a QR pass or type its code to create an attendance row through n8n. The desk updates live, catches duplicates, and lets you correct check-in times."
        action={
          <>
            <Link href="/registrations" className="btn btn-secondary">
              <TicketIcon size={15} />
              View passes
            </Link>
            <Button onClick={() => setScannerOpen(true)}>
              <CameraIcon size={16} />
              Scan QR
            </Button>
          </>
        }
      />

      <div className="stat-grid mb-4">
        <StatCard
          label="Expected"
          value={registrations.loading ? "—" : expected}
          icon={<UsersIcon size={17} />}
          foot={eventFilter ? "Confirmed for this event" : "Confirmed registrations"}
          delay={0}
        />
        <StatCard
          label="Checked in"
          value={attendance.loading ? "—" : checkedIn}
          icon={<CheckCircleIcon size={17} />}
          foot="Attendance rows"
          delay={60}
        />
        <StatCard
          label="Arrival rate"
          value={registrations.loading || attendance.loading ? "—" : `${rate}%`}
          icon={<ScanIcon size={17} />}
          foot={`${checkedIn} of ${expected}`}
          delay={120}
        />
        <StatCard
          label="Still expected"
          value={registrations.loading || attendance.loading ? "—" : remaining}
          icon={<ClockIcon size={17} />}
          foot="Passes not yet scanned"
          delay={180}
        />
      </div>

      {attendance.error ? (
        <div className="mb-4">
          <Banner tone="error">{attendance.error}</Banner>
        </div>
      ) : null}
      {!registrations.loading && registrations.rows.length === 0 ? (
        <div className="mb-4">
          <Banner tone="info">
            No registrations exist yet. Issue a pass from the registrations screen, then return here to check it in.
          </Banner>
        </div>
      ) : null}

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(300px,0.85fr)]">
        <div className="glass-strong relative overflow-hidden panel-pad reveal">
          <div className="absolute right-0 top-0 h-40 w-40 translate-x-1/3 -translate-y-1/3 rounded-full bg-[var(--neon)] opacity-[0.07] blur-3xl" />
          <div className="relative">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="section-label">Live check-in terminal</span>
                <h2 className="mt-1 text-xl font-semibold tracking-[-0.035em]">
                  Scan. Verify. Admit.
                </h2>
                <p className="mt-1 max-w-md text-[0.75rem] leading-relaxed text-[#839687]">
                  The camera scanner runs entirely in this browser. The check-in itself is written
                  by n8n into the attendance table.
                </p>
              </div>
              <span className="chip neon">
                <span className="status-dot" />
                ready
              </span>
            </div>

            <div className="mt-5 flex flex-wrap items-end gap-2">
              <Select
                value={eventFilter}
                onChange={(event) => setEventFilter(event.target.value)}
                aria-label="Filter check-in desk by event"
                className="max-w-sm"
              >
                <option value="">All events</option>
                {[...events.rows]
                  .sort((a, b) => a.date.localeCompare(b.date))
                  .map((event) => (
                    <option key={event.event_id} value={event.event_id}>
                      {event.title}
                    </option>
                  ))}
              </Select>
              <span className="chip mb-1.5">
                {checkedIn}/{expected} in
              </span>
            </div>

            <form
              className="mt-3 flex flex-col gap-2 sm:flex-row"
              onSubmit={(event) => {
                event.preventDefault();
                void processCode(code);
              }}
            >
              <div className="relative min-w-0 flex-1">
                <SearchIcon
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#687a6c]"
                />
                <input
                  value={code}
                  onChange={(event) => {
                    setCode(event.target.value);
                    setInlineError(null);
                  }}
                  className="input pl-9 font-mono uppercase tracking-[0.08em]"
                  placeholder="NX-XXXXXXXX or scan QR"
                  autoComplete="off"
                  autoCapitalize="characters"
                  aria-label="Pass code"
                />
              </div>
              <Button type="submit" size="lg" loading={checkInBusy} className="shrink-0">
                <CheckCircleIcon size={16} />
                Check in
              </Button>
              <Button
                type="button"
                tone="secondary"
                size="lg"
                onClick={() => setScannerOpen(true)}
                className="shrink-0"
              >
                <CameraIcon size={16} />
                Scan
              </Button>
            </form>

            {inlineError ? (
              <p className="mt-2 rounded-lg border border-[rgba(255,99,130,0.2)] bg-[rgba(255,99,130,0.05)] px-3 py-2 text-[0.72rem] text-[#ff9cae]">
                {inlineError}
              </p>
            ) : (
              <p className="mt-2 text-[0.62rem] text-[#657569]">
                Working demo tip: open a pass from Registrations, then scan the QR with your camera
                or copy the code and paste it here.
              </p>
            )}

            {lastCheckIn ? (
              <div className="mt-5 overflow-hidden rounded-2xl border border-[rgba(88,240,167,0.24)] bg-[rgba(88,240,167,0.055)]">
                <div className="pass-ticket border-0 bg-transparent p-4">
                  <div className="flex items-start gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[rgba(88,240,167,0.25)] bg-[rgba(88,240,167,0.09)] text-[var(--mint)]">
                      <CheckCircleIcon size={20} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[0.9rem] font-semibold">
                          {lastCheckIn.already ? "Already checked in" : "Check-in confirmed"}
                        </p>
                        <span className={`badge ${lastCheckIn.already ? "badge-amber" : "badge-mint"}`}>
                          {lastCheckIn.already ? "duplicate scan" : "success"}
                        </span>
                        <button
                          type="button"
                          className="ml-auto text-[0.64rem] text-[#75877a] transition hover:text-[var(--fg)]"
                          onClick={() => setLastCheckIn(null)}
                        >
                          clear
                        </button>
                      </div>
                      <p className="mt-1 text-[0.76rem] text-[#becfc0]">
                        {lastCheckIn.participant_name}
                        <span className="text-[#66786a]"> · </span>
                        {lastCheckIn.event_title}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[0.64rem] text-[#7f9183]">
                        <span className="font-mono">{lastCheckIn.pass_code}</span>
                        <span>{dateTime(lastCheckIn.time_in)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="glass panel-pad reveal" style={{ "--delay": "80ms" } as React.CSSProperties}>
          <div className="panel-head mb-3">
            <div>
              <span className="section-label">Expected guests</span>
              <h2 className="mt-1 text-lg font-semibold tracking-[-0.03em]">
                Not yet scanned
              </h2>
            </div>
            <span className="badge badge-muted">{remaining} left</span>
          </div>

          {expectedGuests.length ? (
            <div className="grid gap-1.5">
              {expectedGuests.map(({ registration, participant, event }) => (
                <div
                  key={registration.registration_id}
                  className="flex items-center gap-2.5 rounded-xl border border-white/[0.055] bg-white/[0.018] px-2.5 py-2 transition hover:border-[rgba(200,255,61,0.18)]"
                >
                  <Avatar name={participant?.name ?? "Unknown"} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.76rem] font-medium">
                      {participant?.name ?? "Unknown participant"}
                    </p>
                    <p className="truncate text-[0.6rem] text-[#6f8173]">
                      {event?.title ?? "Unknown event"} · {registration.pass_code}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    tone="secondary"
                    onClick={() => void quickCheckIn(registration)}
                    loading={checkInBusy}
                    aria-label={`Check in ${participant?.name ?? "participant"}`}
                  >
                    <ScanIcon size={13} />
                    In
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="Everyone is in" icon={<CheckCircleIcon size={20} />}>
              {expected ? "Every confirmed pass for this scope has been scanned." : "No confirmed registrations in this scope yet."}
            </EmptyState>
          )}

          <p className="mt-3 text-[0.6rem] leading-relaxed text-[#637468]">
            Quick actions are a fallback for demos without a webcam. Each one sends the same
            n8n check-in request as a QR scan.
          </p>
        </div>
      </section>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="section-label">Attendance log</span>
          <h2 className="mt-1 text-lg font-semibold tracking-[-0.03em]">
            Checked-in roster
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search checked-in guests..."
            className="w-64"
          />
          <span className="chip">
            <QrIcon size={12} />
            {filteredAttendance.length} rows
          </span>
        </div>
      </div>

      <div className="mt-3">
        {attendance.loading ? (
          <TableSkeleton rows={5} />
        ) : filteredAttendance.length ? (
          <div className="table-shell">
            <div className="table-scroll">
              <table className="data-table" style={{ minWidth: "880px" }}>
                <thead>
                  <tr>
                    <th>Participant</th>
                    <th>Event</th>
                    <th>Pass code</th>
                    <th>Time in</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAttendance.map(({ row, registration, participant, event }) => (
                    <tr key={row.attendance_id}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={participant?.name ?? "Unknown"} />
                          <div>
                            <p className="cell-title">{participant?.name ?? "Unknown"}</p>
                            <p className="cell-sub">{participant?.email ?? "—"}</p>
                          </div>
                        </div>
                      </td>
                      <td>
                        <p className="cell-title">{event?.title ?? "Unknown event"}</p>
                        <p className="cell-sub">{event ? shortDate(event.date) : "—"}</p>
                      </td>
                      <td className="font-mono text-[0.64rem] tracking-[0.08em] text-[#c9d8cb]">
                        {registration?.pass_code ?? "—"}
                      </td>
                      <td>
                        <p>{timeOnly(row.time_in)}</p>
                        <p className="cell-sub">{shortDate(row.time_in)}</p>
                      </td>
                      <td>
                        <span className="badge badge-mint">checked in</span>
                      </td>
                      <td>
                        <div className="table-actions justify-end">
                          <IconButton
                            label="Edit check-in time"
                            onClick={() => openEdit(row)}
                          >
                            <EditIcon size={14} />
                          </IconButton>
                          <IconButton
                            label="Delete attendance row"
                            tone="danger"
                            onClick={() => setDeleting(row)}
                          >
                            <TrashIcon size={14} />
                          </IconButton>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <EmptyState title="No check-ins yet" icon={<QrIcon size={22} />}>
            Scan a pass at the terminal or use a quick action to create the first attendance row.
          </EmptyState>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.015] px-4 py-3 text-[0.62rem] text-[#66766a]">
        <span className="inline-flex items-center gap-2">
          <ArrowRightIcon size={13} className="text-[var(--neon)]" />
          QR payload: <span className="font-mono text-[#aec2ae]">NEXUS:&lt;pass_code&gt;</span>
        </span>
        <Link href="/registrations" className="link-arrow">
          Find a pass <ArrowRightIcon size={12} />
        </Link>
      </div>

      <QrScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(value) => {
          setScannerOpen(false);
          void processCode(value);
        }}
      />

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Edit check-in time"
        eyebrow="Attendance row"
        description="Use this when a guest was admitted but the scan time needs correcting."
        onSubmit={submitEdit}
        submitLabel="Save time"
        busy={attendance.saving}
        error={editError}
      >
        <div className="grid gap-3.5">
          {editingContext ? (
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
              <p className="text-[0.8rem] font-medium">
                {editingContext.participant?.name ?? "Unknown participant"}
              </p>
              <p className="mt-0.5 text-[0.68rem] text-[#7c8e80]">
                {editingContext.event?.title ?? "Unknown event"} ·{" "}
                {editingContext.registration?.pass_code ?? "No pass code"}
              </p>
            </div>
          ) : null}
          <Field label="Time in">
            <TextInput
              required
              type="datetime-local"
              value={editTime}
              onChange={(event) => setEditTime(event.target.value)}
            />
          </Field>
          <p className="text-[0.65rem] leading-relaxed text-[#748679]">
            This sends an UPDATE request for the attendance table through the same n8n webhook.
          </p>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
        busy={deleteBusy}
        title="Delete this attendance row?"
        description="The participant will show as not checked in again. Their registration and QR pass remain valid."
      />
    </div>
  );
}
