"use client";

import { FormEvent, useMemo, useState } from "react";
import {
  ArrowRightIcon,
  CheckCircleIcon,
  EditIcon,
  MailIcon,
  PlusIcon,
  TrashIcon,
  UserPlusIcon,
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
  StatCard,
  TableSkeleton,
  TextInput,
} from "@/components/ui";
import { useToast } from "@/components/ToastProvider";
import { useCrud } from "@/components/useCrud";
import { normalizeEmail, relativeTime, shortDate } from "@/lib/format";
import type {
  AttendanceRow,
  Participant,
  Registration,
} from "@/lib/types";
import Link from "next/link";

type ParticipantForm = {
  name: string;
  email: string;
};

export default function ParticipantsPage() {
  const participants = useCrud<Participant>("participants");
  const registrations = useCrud<Registration>("registrations");
  const attendance = useCrud<AttendanceRow>("attendance");
  const { push } = useToast();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Participant | null>(null);
  const [form, setForm] = useState<ParticipantForm>({ name: "", email: "" });
  const [formError, setFormError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [deleting, setDeleting] = useState<Participant | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const stats = useMemo(() => {
    const attendanceSet = new Set(
      attendance.rows.map((row) => row.registration_id),
    );
    const registrationsByParticipant = new Map<string, Registration[]>();

    for (const registration of registrations.rows) {
      const current = registrationsByParticipant.get(registration.participant_id) ?? [];
      current.push(registration);
      registrationsByParticipant.set(registration.participant_id, current);
    }

    const checkedInByParticipant = new Map<string, number>();
    for (const [participantId, rows] of registrationsByParticipant) {
      const count = rows.filter((row) => attendanceSet.has(row.registration_id)).length;
      checkedInByParticipant.set(participantId, count);
    }

    return { registrationsByParticipant, checkedInByParticipant };
  }, [registrations.rows, attendance.rows]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return [...participants.rows]
      .filter((participant) =>
        term
          ? `${participant.name} ${participant.email}`.toLowerCase().includes(term)
          : true,
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [participants.rows, query]);

  const registeredParticipants = participants.rows.filter((participant) =>
    stats.registrationsByParticipant.has(participant.participant_id),
  ).length;

  function openCreate() {
    setEditing(null);
    setForm({ name: "", email: "" });
    setFormError(null);
    setOpen(true);
  }

  function openEdit(participant: Participant) {
    setEditing(participant);
    setForm({ name: participant.name, email: participant.email });
    setFormError(null);
    setOpen(true);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const name = form.name.trim();
    const email = normalizeEmail(form.email);
    if (!name || !email) {
      setFormError("Name and email are required.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFormError("Enter a valid email address.");
      return;
    }

    try {
      if (editing) {
        await participants.mutate({
          action: "update",
          id: editing.participant_id,
          data: { name, email },
        });
        push({
          tone: "success",
          title: "Participant updated",
          message: "n8n wrote the change to the participants table.",
        });
      } else {
        await participants.mutate({
          action: "create",
          data: { name, email },
        });
        push({
          tone: "success",
          title: "Participant added",
          message: "They can now be registered for an event.",
        });
      }
      setOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Could not save this participant.",
      );
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await participants.mutate({
        action: "delete",
        id: deleting.participant_id,
      });
      await Promise.allSettled([
        registrations.refresh(),
        attendance.refresh(),
      ]);
      push({
        tone: "success",
        title: "Participant removed",
        message: "Their registrations and attendance were cascaded by Supabase.",
      });
      setDeleting(null);
    } catch (err) {
      push({
        tone: "error",
        title: "Delete failed",
        message: err instanceof Error ? err.message : "The participant was not deleted.",
      });
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Campus roster"
        title="Participants"
        description="One record per student. Registrations link participants to events, and every confirmed registration receives a unique QR pass code."
        action={
          <Button onClick={openCreate}>
            <PlusIcon size={16} />
            Add participant
          </Button>
        }
      />

      <div className="stat-grid mb-4">
        <StatCard
          label="Total roster"
          value={participants.loading ? "—" : participants.rows.length}
          icon={<UsersIcon size={17} />}
          foot="Participants table"
          delay={0}
        />
        <StatCard
          label="Registered"
          value={participants.loading ? "—" : registeredParticipants}
          icon={<UserPlusIcon size={17} />}
          foot="Have at least one event pass"
          delay={60}
        />
        <StatCard
          label="Not registered"
          value={
            participants.loading
              ? "—"
              : Math.max(0, participants.rows.length - registeredParticipants)
          }
          icon={<MailIcon size={17} />}
          foot="Ready to invite"
          delay={120}
        />
        <StatCard
          label="Scans"
          value={attendance.loading ? "—" : attendance.rows.length}
          icon={<CheckCircleIcon size={17} />}
          foot="Total check-ins"
          delay={180}
        />
      </div>

      {participants.error ? (
        <div className="mb-4">
          <Banner tone="error">{participants.error}</Banner>
        </div>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search name or email..."
          className="max-w-sm"
        />
        <span className="chip">
          <UsersIcon size={12} />
          {filtered.length} {filtered.length === 1 ? "person" : "people"}
        </span>
      </div>

      {participants.loading ? (
        <TableSkeleton rows={5} />
      ) : filtered.length ? (
        <div className="table-shell">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Participant</th>
                  <th>Email</th>
                  <th>Passes</th>
                  <th>Checked in</th>
                  <th>Added</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((participant) => {
                  const passes =
                    stats.registrationsByParticipant.get(participant.participant_id) ??
                    [];
                  const checkedIn =
                    stats.checkedInByParticipant.get(participant.participant_id) ?? 0;

                  return (
                    <tr key={participant.participant_id}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={participant.name} />
                          <div>
                            <p className="cell-title">{participant.name}</p>
                            <p className="cell-sub font-mono">
                              {participant.participant_id.slice(0, 8).toUpperCase()}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td>
                        <a
                          href={`mailto:${participant.email}`}
                          className="inline-flex items-center gap-1.5 text-[#a9bbab] transition hover:text-[var(--neon)]"
                        >
                          <MailIcon size={12} />
                          {participant.email}
                        </a>
                      </td>
                      <td>
                        <span className={passes.length ? "badge badge-neon" : "badge badge-muted"}>
                          {passes.length} {passes.length === 1 ? "pass" : "passes"}
                        </span>
                      </td>
                      <td>
                        <span className={checkedIn ? "badge badge-mint" : "badge badge-muted"}>
                          {checkedIn} scans
                        </span>
                      </td>
                      <td>
                        <p>{shortDate(participant.created_at)}</p>
                        <p className="cell-sub">{relativeTime(participant.created_at)}</p>
                      </td>
                      <td>
                        <div className="table-actions justify-end">
                          <IconButton
                            label={`Edit ${participant.name}`}
                            onClick={() => openEdit(participant)}
                          >
                            <EditIcon size={14} />
                          </IconButton>
                          <IconButton
                            label={`Delete ${participant.name}`}
                            tone="danger"
                            onClick={() => setDeleting(participant)}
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
          title={query ? "No participants match that search" : "The roster is empty"}
          icon={<UsersIcon size={22} />}
          action={
            <Button onClick={openCreate} size="sm">
              <PlusIcon size={14} />
              Add participant
            </Button>
          }
        >
          Add a participant first, then issue a pass from the registrations screen.
        </EmptyState>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.015] px-4 py-3 text-[0.62rem] text-[#66766a]">
        <span className="inline-flex items-center gap-2">
          <ArrowRightIcon size={13} className="text-[var(--neon)]" />
          Next: register a participant for an event to generate a QR pass.
        </span>
        <Link href="/registrations" className="link-arrow">
          Open registrations <ArrowRightIcon size={12} />
        </Link>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit participant" : "Add participant"}
        eyebrow="Participants table"
        description="The email is unique. n8n writes the row into Supabase."
        onSubmit={onSubmit}
        submitLabel={editing ? "Save changes" : "Add participant"}
        busy={participants.saving}
        error={formError}
      >
        <div className="grid gap-3.5">
          <Field label="Full name">
            <TextInput
              required
              value={form.name}
              onChange={(event) =>
                setForm((current) => ({ ...current, name: event.target.value }))
              }
              placeholder="Maya Santos"
            />
          </Field>
          <Field label="Email" hint="used for confirmation">
            <TextInput
              required
              type="email"
              value={form.email}
              onChange={(event) =>
                setForm((current) => ({ ...current, email: event.target.value }))
              }
              placeholder="maya@campus.edu"
            />
          </Field>
          <div className="rounded-xl border border-[rgba(200,255,61,0.13)] bg-[rgba(200,255,61,0.035)] px-3 py-2.5">
            <p className="font-mono text-[0.58rem] uppercase tracking-[0.08em] text-[#8aa07e]">
              Webhook body
            </p>
            <p className="mt-1 font-mono text-[0.64rem] text-[#c3d6b0]">
              {`{ table: "participants", action: "${editing ? "update" : "create"}", data: { name, email } }`}
            </p>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
        busy={deleteBusy}
        title="Remove this participant?"
        description={
          deleting
            ? `${deleting.name} will be deleted. Their event registrations and attendance records will be removed by the database cascade.`
            : ""
        }
      />
    </div>
  );
}
