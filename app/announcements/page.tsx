"use client";

import Link from "next/link";
import { FormEvent, useMemo, useState, type CSSProperties } from "react";
import {
  ArrowRightIcon,
  CalendarIcon,
  EditIcon,
  MailIcon,
  MegaphoneIcon,
  PinIcon,
  PlusIcon,
  SendIcon,
  TrashIcon,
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
  Select,
  StatCard,
  TextArea,
} from "@/components/ui";
import { useToast } from "@/components/ToastProvider";
import { useCrud } from "@/components/useCrud";
import { relativeTime, shortDate } from "@/lib/format";
import type { Announcement, EventRow } from "@/lib/types";

type AnnouncementForm = {
  event_id: string;
  message: string;
};

export default function AnnouncementsPage() {
  const announcements = useCrud<Announcement>("announcements");
  const events = useCrud<EventRow>("events");
  const { push } = useToast();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [form, setForm] = useState<AnnouncementForm>({
    event_id: "",
    message: "",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [eventFilter, setEventFilter] = useState("");
  const [deleting, setDeleting] = useState<Announcement | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const eventById = useMemo(
    () => new Map(events.rows.map((event) => [event.event_id, event])),
    [events.rows],
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return [...announcements.rows]
      .filter((announcement) => {
        if (eventFilter && announcement.event_id !== eventFilter) return false;
        if (!term) return true;
        const event = eventById.get(announcement.event_id);
        return [announcement.message, event?.title, event?.location]
          .join(" ")
          .toLowerCase()
          .includes(term);
      })
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() -
          new Date(a.created_at).getTime(),
      );
  }, [announcements.rows, query, eventFilter, eventById]);

  const coveredEvents = useMemo(
    () => new Set(announcements.rows.map((row) => row.event_id)).size,
    [announcements.rows],
  );

  const latest = [...announcements.rows].sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  )[0];

  function openCreate() {
    const nextEvent = [...events.rows].sort((a, b) =>
      a.date.localeCompare(b.date),
    )[0];
    setEditing(null);
    setForm({ event_id: nextEvent?.event_id ?? "", message: "" });
    setFormError(null);
    setOpen(true);
  }

  function openEdit(announcement: Announcement) {
    setEditing(announcement);
    setForm({ event_id: announcement.event_id, message: announcement.message });
    setFormError(null);
    setOpen(true);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const message = form.message.trim();
    if (!form.event_id) {
      setFormError("Choose the event this announcement belongs to.");
      return;
    }
    if (!message) {
      setFormError("Write a message before publishing.");
      return;
    }

    try {
      if (editing) {
        await announcements.mutate({
          action: "update",
          id: editing.announcement_id,
          data: { event_id: form.event_id, message },
        });
        push({
          tone: "success",
          title: "Announcement updated",
          message: "The message was edited through the n8n webhook.",
        });
      } else {
        await announcements.mutate({
          action: "create",
          data: { event_id: form.event_id, message },
        });
        push({
          tone: "success",
          title: "Announcement published",
          message: "It is now attached to the event in Supabase.",
        });
      }
      setOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Could not save the announcement.",
      );
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await announcements.mutate({
        action: "delete",
        id: deleting.announcement_id,
      });
      push({
        tone: "success",
        title: "Announcement deleted",
        message: "The event itself and its other records were left untouched.",
      });
      setDeleting(null);
    } catch (err) {
      push({
        tone: "error",
        title: "Delete failed",
        message:
          err instanceof Error
            ? err.message
            : "The announcement was not deleted.",
      });
    } finally {
      setDeleteBusy(false);
    }
  }

  const selectedEvent = events.rows.find(
    (event) => event.event_id === form.event_id,
  );
  const canPublish = events.rows.length > 0;

  return (
    <div>
      <PageHeader
        eyebrow="Broadcast desk"
        title="Announcements"
        description="Write event updates, attach them to the right event, and keep the campus informed. Each message is a row created through n8n in the announcements table."
        action={
          <>
            <Link href="/events" className="btn btn-secondary">
              <CalendarIcon size={15} />
              View events
            </Link>
            <Button onClick={openCreate} disabled={!canPublish}>
              <PlusIcon size={16} />
              New announcement
            </Button>
          </>
        }
      />

      <div className="stat-grid mb-4">
        <StatCard
          label="Announcements"
          value={announcements.loading ? "—" : announcements.rows.length}
          icon={<MegaphoneIcon size={17} />}
          foot="Messages on the board"
          delay={0}
        />
        <StatCard
          label="Events covered"
          value={announcements.loading ? "—" : coveredEvents}
          icon={<CalendarIcon size={17} />}
          foot={`Across ${events.rows.length} events`}
          delay={60}
        />
        <StatCard
          label="Latest post"
          value={
            announcements.loading
              ? "—"
              : latest
                ? relativeTime(latest.created_at)
                : "None"
          }
          icon={<SendIcon size={17} />}
          foot={latest ? "Written through n8n" : "Publish the first update"}
          delay={120}
        />
        <StatCard
          label="Publishing path"
          value="n8n"
          icon={<MailIcon size={17} />}
          foot="Webhook → Supabase"
          delay={180}
        />
      </div>

      {announcements.error ? (
        <div className="mb-4">
          <Banner tone="error">{announcements.error}</Banner>
        </div>
      ) : null}
      {!canPublish && !events.loading ? (
        <div className="mb-4">
          <Banner tone="info">
            Create an event first. Announcements always belong to an event, so
            the database relationship is preserved.
          </Banner>
        </div>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search messages or events..."
            className="max-w-sm"
          />
          <Select
            value={eventFilter}
            onChange={(event) => setEventFilter(event.target.value)}
            aria-label="Filter announcements by event"
            className="max-w-xs"
          >
            <option value="">All events</option>
            {events.rows.map((event) => (
              <option key={event.event_id} value={event.event_id}>
                {event.title}
              </option>
            ))}
          </Select>
        </div>
        <span className="chip">
          <MegaphoneIcon size={12} />
          {filtered.length} {filtered.length === 1 ? "post" : "posts"}
        </span>
      </div>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          {announcements.loading ? (
            <div className="event-grid">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="glass panel-pad">
                  <div className="skeleton h-4 w-28" />
                  <div className="skeleton mt-3 h-5 w-4/5" />
                  <div className="skeleton mt-2 h-3 w-full" />
                  <div className="skeleton mt-2 h-3 w-3/4" />
                </div>
              ))}
            </div>
          ) : filtered.length ? (
            <div className="event-grid">
              {filtered.map((announcement, index) => {
                const event = eventById.get(announcement.event_id);
                return (
                  <article
                    key={announcement.announcement_id}
                    className="glass glass-card panel-pad reveal flex flex-col"
                    style={
                      {
                        "--delay": `${Math.min(index * 55, 280)}ms`,
                      } as CSSProperties
                    }
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[rgba(200,255,61,0.2)] bg-[rgba(200,255,61,0.06)] text-[var(--neon)]">
                        <MegaphoneIcon size={18} />
                      </span>
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <span className="badge badge-neon">
                          <PinIcon size={10} />
                          {event?.title ?? "Unknown event"}
                        </span>
                      </div>
                    </div>

                    <p className="mt-4 whitespace-pre-wrap text-[0.86rem] leading-relaxed text-[#d3e0d4]">
                      {announcement.message}
                    </p>

                    <div className="mt-auto pt-4">
                      <div className="hairline mb-3 opacity-60" />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-[0.64rem] text-[#718376]">
                          <p className="inline-flex items-center gap-1.5">
                            <CalendarIcon size={11} />
                            {event ? shortDate(event.date) : "No event date"}
                            {event?.location ? ` · ${event.location}` : ""}
                          </p>
                          <p className="mt-1 font-mono uppercase tracking-[0.08em]">
                            Posted {relativeTime(announcement.created_at)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <IconButton
                            label="Edit announcement"
                            onClick={() => openEdit(announcement)}
                          >
                            <EditIcon size={14} />
                          </IconButton>
                          <IconButton
                            label="Delete announcement"
                            tone="danger"
                            onClick={() => setDeleting(announcement)}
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
              title={
                query || eventFilter
                  ? "No announcements match those filters"
                  : "No announcements yet"
              }
              icon={<MegaphoneIcon size={22} />}
              action={
                <Button onClick={openCreate} size="sm" disabled={!canPublish}>
                  <PlusIcon size={14} />
                  Publish an announcement
                </Button>
              }
            >
              Attach a short message to an event. It is written to the
              announcements table through the unified n8n webhook.
            </EmptyState>
          )}
        </div>

        <aside className="grid content-start gap-4">
          <div className="glass-strong panel-pad reveal">
            <span className="section-label">Publishing pipeline</span>
            <h2 className="mt-1 text-lg font-semibold tracking-[-0.03em]">
              One message, one webhook
            </h2>
            <div className="mt-4 grid gap-2.5">
              {[
                {
                  icon: <PlusIcon size={13} />,
                  title: "Compose",
                  copy: "Choose an event and write the update.",
                },
                {
                  icon: <SendIcon size={13} />,
                  title: "POST to n8n",
                  copy: "The browser sends table, action, and data.",
                },
                {
                  icon: <MegaphoneIcon size={13} />,
                  title: "Supabase insert",
                  copy: "n8n writes the announcements row.",
                },
              ].map((step, index) => (
                <div
                  key={step.title}
                  className="flex gap-2.5 rounded-xl border border-white/[0.055] bg-white/[0.018] p-2.5"
                >
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border border-[rgba(200,255,61,0.16)] bg-[rgba(200,255,61,0.055)] text-[var(--neon)]">
                    {step.icon}
                  </span>
                  <div>
                    <p className="text-[0.73rem] font-medium text-[#d2dfd3]">
                      {index + 1}. {step.title}
                    </p>
                    <p className="mt-0.5 text-[0.64rem] leading-relaxed text-[#7f9183]">
                      {step.copy}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div
            className="glass panel-pad reveal"
            style={{ "--delay": "80ms" } as CSSProperties}
          >
            <span className="section-label">Event coverage</span>
            <h2 className="mt-1 text-lg font-semibold tracking-[-0.03em]">
              Where posts land
            </h2>
            <div className="mt-3 grid gap-1.5">
              {events.rows.length ? (
                [...events.rows]
                  .sort((a, b) => a.date.localeCompare(b.date))
                  .map((event) => {
                    const count = announcements.rows.filter(
                      (announcement) => announcement.event_id === event.event_id,
                    ).length;
                    return (
                      <div
                        key={event.event_id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-white/[0.015] px-2.5 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[0.72rem] font-medium text-[#c6d4c8]">
                            {event.title}
                          </p>
                          <p className="text-[0.58rem] text-[#687a6c]">
                            {shortDate(event.date)}
                          </p>
                        </div>
                        <span className={count ? "badge badge-neon" : "badge badge-muted"}>
                          {count}
                        </span>
                      </div>
                    );
                  })
              ) : (
                <p className="text-[0.7rem] text-[#7b8d7f]">
                  No events yet. Create one from the Events page.
                </p>
              )}
            </div>
            <Link href="/events" className="link-arrow mt-3 text-[0.62rem]">
              Manage the calendar <ArrowRightIcon size={12} />
            </Link>
          </div>
        </aside>
      </section>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.015] px-4 py-3 text-[0.62rem] text-[#66766a]">
        <span className="inline-flex items-center gap-2">
          <MegaphoneIcon size={13} className="text-[var(--neon)]" />
          Announcing an event is a create request on the announcement table.
        </span>
        <Link href="/architecture" className="link-arrow">
          See the data flow <ArrowRightIcon size={12} />
        </Link>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit announcement" : "Publish announcement"}
        eyebrow={editing ? "Update through n8n" : "Write through n8n"}
        description="Messages are linked to an event by event_id. n8n validates the request and writes it to Supabase."
        onSubmit={onSubmit}
        submitLabel={editing ? "Save changes" : "Publish announcement"}
        busy={announcements.saving}
        error={formError}
      >
        <div className="grid gap-3.5">
          <Field label="Event">
            <Select
              required
              value={form.event_id}
              onChange={(event) =>
                setForm((current) => ({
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

          <Field
            label="Message"
            hint={`${form.message.length}/480 characters`}
          >
            <TextArea
              required
              maxLength={480}
              value={form.message}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  message: event.target.value,
                }))
              }
              placeholder="Doors open at 5:30 PM. Bring your student ID and your QR pass."
            />
          </Field>

          <div className="rounded-xl border border-[rgba(200,255,61,0.13)] bg-[rgba(200,255,61,0.035)] p-3">
            <div className="flex items-center gap-2">
              <span className="grid h-6 w-6 place-items-center rounded-md bg-[rgba(200,255,61,0.1)] text-[var(--neon)]">
                <MegaphoneIcon size={13} />
              </span>
              <p className="text-[0.72rem] font-medium text-[#cfdfca]">
                Live preview
              </p>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-[0.74rem] leading-relaxed text-[#aebfaf]">
              {form.message.trim() || "Your announcement will appear here."}
            </p>
            {selectedEvent ? (
              <p className="mt-2 font-mono text-[0.58rem] uppercase tracking-[0.08em] text-[#75887a]">
                {selectedEvent.title} · {shortDate(selectedEvent.date)}
              </p>
            ) : null}
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5">
            <p className="font-mono text-[0.58rem] uppercase tracking-[0.08em] text-[#8aa07e]">
              Webhook body
            </p>
            <p className="mt-1 break-all font-mono text-[0.62rem] text-[#c3d6b0]">
              {`{ table: "announcements", action: "${editing ? "update" : "create"}", data: { event_id, message } }`}
            </p>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
        busy={deleteBusy}
        title="Delete this announcement?"
        description="The message will be removed from the board. The event and its other records stay intact."
      />
    </div>
  );
}
