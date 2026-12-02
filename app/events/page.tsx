"use client";

import Link from "next/link";
import { FormEvent, useMemo, useState } from "react";
import {
  ArrowRightIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  EditIcon,
  PinIcon,
  PlusIcon,
  TicketIcon,
  TrashIcon,
  UsersIcon,
} from "@/components/Icons";
import {
  Banner,
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  IconButton,
  Modal,
  PageHeader,
  SearchInput,
  Skeleton,
  TextArea,
  TextInput,
} from "@/components/ui";
import { useToast } from "@/components/ToastProvider";
import { useCrud } from "@/components/useCrud";
import {
  countdownLabel,
  daysUntil,
  eventDay,
  isPast,
  percent,
} from "@/lib/format";
import type {
  AttendanceRow,
  EventRow,
  Registration,
} from "@/lib/types";

type EventForm = {
  title: string;
  date: string;
  location: string;
  description: string;
  capacity: string;
};

function nextWeek() {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function emptyForm(): EventForm {
  return {
    title: "",
    date: nextWeek(),
    location: "",
    description: "",
    capacity: "100",
  };
}

export default function EventsPage() {
  const events = useCrud<EventRow>("events");
  const registrations = useCrud<Registration>("registrations");
  const attendance = useCrud<AttendanceRow>("attendance");
  const { push } = useToast();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<EventRow | null>(null);
  const [form, setForm] = useState<EventForm>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<"upcoming" | "past" | "all">("upcoming");
  const [deleting, setDeleting] = useState<EventRow | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const stats = useMemo(() => {
    const registeredByEvent = new Map<string, number>();
    const checkedInByEvent = new Map<string, number>();
    const attendanceSet = new Set(
      attendance.rows.map((row) => row.registration_id),
    );

    for (const registration of registrations.rows) {
      registeredByEvent.set(
        registration.event_id,
        (registeredByEvent.get(registration.event_id) ?? 0) + 1,
      );
      if (attendanceSet.has(registration.registration_id)) {
        checkedInByEvent.set(
          registration.event_id,
          (checkedInByEvent.get(registration.event_id) ?? 0) + 1,
        );
      }
    }

    return { registeredByEvent, checkedInByEvent };
  }, [registrations.rows, attendance.rows]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return [...events.rows]
      .filter((event) => {
        if (scope === "upcoming" && isPast(event.date)) return false;
        if (scope === "past" && !isPast(event.date)) return false;
        if (!term) return true;
        return [event.title, event.location, event.description]
          .join(" ")
          .toLowerCase()
          .includes(term);
      })
      .sort((a, b) => {
        if (scope === "past") return b.date.localeCompare(a.date);
        return a.date.localeCompare(b.date);
      });
  }, [events.rows, query, scope]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm());
    setFormError(null);
    setOpen(true);
  }

  function openEdit(event: EventRow) {
    setEditing(event);
    setForm({
      title: event.title,
      date: event.date?.slice(0, 10) ?? "",
      location: event.location,
      description: event.description ?? "",
      capacity: String(event.capacity ?? 100),
    });
    setFormError(null);
    setOpen(true);
  }

  async function onSubmit(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault();
    setFormError(null);

    const capacity = Number(form.capacity);
    if (!form.title.trim() || !form.date || !form.location.trim()) {
      setFormError("Title, date, and location are required.");
      return;
    }
    if (!Number.isFinite(capacity) || capacity < 1) {
      setFormError("Capacity must be a positive number.");
      return;
    }

    const data = {
      title: form.title.trim(),
      date: form.date,
      location: form.location.trim(),
      description: form.description.trim(),
      capacity,
    };

    try {
      if (editing) {
        await events.mutate({
          action: "update",
          id: editing.event_id,
          data,
        });
        push({
          tone: "success",
          title: "Event updated",
          message: "The change was written through n8n into Supabase.",
        });
      } else {
        await events.mutate({ action: "create", data });
        push({
          tone: "success",
          title: "Event created",
          message: "The new event is now live in Supabase.",
        });
      }
      setOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Could not save the event.",
      );
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await events.mutate({ action: "delete", id: deleting.event_id });
      await Promise.allSettled([
        registrations.refresh(),
        attendance.refresh(),
      ]);
      push({
        tone: "success",
        title: "Event deleted",
        message: "Related registrations, attendance, and announcements were removed by the database cascade.",
      });
      setDeleting(null);
    } catch (err) {
      push({
        tone: "error",
        title: "Delete failed",
        message: err instanceof Error ? err.message : "The event was not deleted.",
      });
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Event inventory"
        title="Events"
        description="Create and maintain the campus calendar. Events are the parent table for registrations and announcements, and each registration gets a scannable QR pass."
        action={
          <Button onClick={openCreate}>
            <PlusIcon size={16} />
            New event
          </Button>
        }
      />

      {events.error ? (
        <div className="mb-4">
          <Banner tone="error">{events.error}</Banner>
        </div>
      ) : null}
      {events.rows.length === 0 && !events.loading && !events.error ? (
        <div className="mb-4">
          <Banner tone="info">
            No events yet. Create one first, then register participants and issue QR passes.
          </Banner>
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search events, venues..."
            className="max-w-sm"
          />
          <div className="segmented" role="group" aria-label="Filter events">
            {(["upcoming", "past", "all"] as const).map((value) => (
              <button
                key={value}
                type="button"
                className={scope === value ? "active" : undefined}
                onClick={() => setScope(value)}
              >
                {value}
              </button>
            ))}
          </div>
        </div>
        <span className="chip">
          <CalendarIcon size={12} />
          {filtered.length} {filtered.length === 1 ? "event" : "events"}
        </span>
      </div>

      {events.loading ? (
        <div className="event-grid">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="glass panel-pad">
              <div className="flex gap-3">
                <Skeleton className="h-16 w-14" />
                <div className="flex-1">
                  <Skeleton className="h-5 w-4/5" />
                  <Skeleton className="mt-2 h-3 w-3/5" />
                </div>
              </div>
              <Skeleton className="mt-5 h-16 w-full" />
              <Skeleton className="mt-4 h-10 w-full" />
            </div>
          ))}
        </div>
      ) : filtered.length ? (
        <div className="event-grid">
          {filtered.map((event, index) => {
            const registered = stats.registeredByEvent.get(event.event_id) ?? 0;
            const checkedIn = stats.checkedInByEvent.get(event.event_id) ?? 0;
            const capacity = event.capacity || 100;
            const past = isPast(event.date);
            const day = eventDay(event.date);
            const until = daysUntil(event.date);

            return (
              <article
                key={event.event_id}
                className="glass glass-card panel-pad reveal flex flex-col"
                style={{ "--delay": `${Math.min(index * 60, 300)}ms` } as React.CSSProperties}
              >
                <div className="flex items-start gap-3">
                  <div className="date-tile">
                    <span className="month">{day.month}</span>
                    <span className="day">{day.day}</span>
                    <span className="weekday">{day.weekday}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`badge ${past ? "badge-muted" : until === 0 ? "badge-neon" : "badge-mint"}`}>
                        {past ? "past event" : countdownLabel(event.date)}
                      </span>
                      <span className="badge badge-muted">
                        <UsersIcon size={10} />
                        {registered} registered
                      </span>
                    </div>
                    <h2 className="mt-2 text-[1.02rem] font-semibold leading-snug tracking-[-0.025em]">
                      {event.title}
                    </h2>
                    <p className="mt-1 flex items-center gap-1.5 text-[0.7rem] text-[#849688]">
                      <PinIcon size={12} className="text-[#9cb18f]" />
                      {event.location}
                    </p>
                  </div>
                </div>

                <p className="mt-3 line-clamp-2 min-h-10 text-[0.75rem] leading-relaxed text-[#8fa294]">
                  {event.description || "No description yet."}
                </p>

                <div className="mt-auto pt-4">
                  <div className="mb-1.5 flex items-center justify-between text-[0.6rem]">
                    <span className="text-[#778a7c]">
                      <CheckCircleIcon size={11} className="mr-1 inline text-[var(--neon)]" />
                      {checkedIn} checked in
                    </span>
                    <span className="font-mono text-[#a3b4a6]">
                      {registered}/{capacity} seats
                    </span>
                  </div>
                  <div className="progress">
                    <span style={{ width: `${percent(registered, capacity)}%` }} />
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                    <Link href="/registrations" className="link-arrow">
                      <TicketIcon size={13} />
                      Registrations
                    </Link>
                    <div className="flex items-center gap-1.5">
                      <IconButton label={`Edit ${event.title}`} onClick={() => openEdit(event)}>
                        <EditIcon size={14} />
                      </IconButton>
                      <IconButton
                        label={`Delete ${event.title}`}
                        tone="danger"
                        onClick={() => setDeleting(event)}
                      >
                        <TrashIcon size={14} />
                      </IconButton>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState
          title={query ? "No events match that search" : "No events in this view"}
          icon={<CalendarIcon size={22} />}
          action={
            <Button onClick={openCreate} size="sm">
              <PlusIcon size={14} />
              Create event
            </Button>
          }
        >
          Add a title, date, venue, and capacity. It will be written through n8n to the
          events table in Supabase.
        </EmptyState>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.015] px-4 py-3 text-[0.62rem] text-[#66766a]">
        <span className="inline-flex items-center gap-2">
          <ClockIcon size={13} className="text-[var(--neon)]" />
          Every create, edit, and delete is a POST to the same n8n webhook.
        </span>
        <Link href="/architecture" className="link-arrow">
          See data flow <ArrowRightIcon size={12} />
        </Link>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit event" : "Create event"}
        eyebrow={editing ? "Update through n8n" : "Write through n8n"}
        description="The payload is sent to the unified webhook and n8n writes it into Supabase."
        onSubmit={onSubmit}
        submitLabel={editing ? "Save changes" : "Create event"}
        busy={events.saving}
        error={formError}
      >
        <div className="grid gap-3.5">
          <Field label="Event title">
            <TextInput
              required
              value={form.title}
              onChange={(changeEvent) =>
                setForm((current) => ({ ...current, title: changeEvent.target.value }))
              }
              placeholder="Neon Nights: Campus Music Fest"
            />
          </Field>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="Date">
              <TextInput
                required
                type="date"
                value={form.date}
                onChange={(changeEvent) =>
                  setForm((current) => ({ ...current, date: changeEvent.target.value }))
                }
              />
            </Field>
            <Field label="Capacity" hint="seats">
              <TextInput
                required
                type="number"
                min={1}
                value={form.capacity}
                onChange={(changeEvent) =>
                  setForm((current) => ({ ...current, capacity: changeEvent.target.value }))
                }
              />
            </Field>
          </div>
          <Field label="Location">
            <TextInput
              required
              value={form.location}
              onChange={(changeEvent) =>
                setForm((current) => ({ ...current, location: changeEvent.target.value }))
              }
              placeholder="Grand Auditorium"
            />
          </Field>
          <Field label="Description" hint="shown on the event card">
            <TextArea
              value={form.description}
              onChange={(changeEvent) =>
                setForm((current) => ({
                  ...current,
                  description: changeEvent.target.value,
                }))
              }
              placeholder="What should students expect?"
            />
          </Field>
          <div className="rounded-xl border border-[rgba(200,255,61,0.13)] bg-[rgba(200,255,61,0.035)] px-3 py-2.5">
            <p className="font-mono text-[0.58rem] uppercase tracking-[0.08em] text-[#8aa07e]">
              Webhook body
            </p>
            <p className="mt-1 font-mono text-[0.64rem] text-[#c3d6b0]">
              {`{ table: "events", action: "${editing ? "update" : "create"}", data: { title, date, location, description, capacity } }`}
            </p>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
        busy={deleteBusy}
        title="Delete this event?"
        description={
          deleting
            ? `"${deleting.title}" will be removed. Registrations, attendance rows, and announcements attached to it will also be deleted by the database cascade.`
            : ""
        }
      />
    </div>
  );
}
