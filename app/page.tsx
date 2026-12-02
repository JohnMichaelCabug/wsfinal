"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  DatabaseIcon,
  MailIcon,
  MegaphoneIcon,
  NetworkIcon,
  PinIcon,
  QrIcon,
  RefreshIcon,
  ScanIcon,
  ServerIcon,
  SparklesIcon,
  TicketIcon,
  UserPlusIcon,
  UsersIcon,
} from "@/components/Icons";
import {
  AnimatedNumber,
  Avatar,
  Banner,
  Button,
  EmptyState,
  Panel,
  Skeleton,
  StatCard,
  StatusBadge,
} from "@/components/ui";
import { callN8nRows } from "@/lib/n8n";
import {
  countdownLabel,
  eventDay,
  isPast,
  longDate,
  percent,
  relativeTime,
  shortDate,
  timeOnly,
} from "@/lib/format";
import type {
  Announcement,
  AttendanceRow,
  EventRow,
  Participant,
  Registration,
} from "@/lib/types";

type DashboardData = {
  events: EventRow[];
  participants: Participant[];
  registrations: Registration[];
  attendance: AttendanceRow[];
  announcements: Announcement[];
};

const emptyData: DashboardData = {
  events: [],
  participants: [],
  registrations: [],
  attendance: [],
  announcements: [],
};

const tickerCopy = [
  "Next.js frontend",
  "n8n webhook engine",
  "Supabase PostgreSQL",
  "QR access passes",
  "Live check-in desk",
  "Zero Supabase client in Next.js",
];

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData>(emptyData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const [events, participants, registrations, attendance, announcements] =
          await Promise.all([
            callN8nRows<EventRow>({ table: "events", action: "read" }),
            callN8nRows<Participant>({ table: "participants", action: "read" }),
            callN8nRows<Registration>({ table: "registrations", action: "read" }),
            callN8nRows<AttendanceRow>({ table: "attendance", action: "read" }),
            callN8nRows<Announcement>({ table: "announcements", action: "read" }),
          ]);

        if (!cancelled) {
          setData({
            events,
            participants,
            registrations,
            attendance,
            announcements,
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Could not load the live board.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const lookups = useMemo(() => {
    const participantById = new Map(
      data.participants.map((participant) => [participant.participant_id, participant]),
    );
    const eventById = new Map(
      data.events.map((event) => [event.event_id, event]),
    );
    const attendanceByRegistration = new Map(
      data.attendance.map((row) => [row.registration_id, row]),
    );

    return {
      participantById,
      eventById,
      attendanceByRegistration,
    };
  }, [data]);

  const upcoming = useMemo(
    () =>
      data.events
        .filter((event) => !isPast(event.date))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [data.events],
  );

  const nextEvent = upcoming[0] ?? null;
  const nextEventRegistrations = useMemo(
    () =>
      nextEvent
        ? data.registrations.filter(
            (registration) => registration.event_id === nextEvent.event_id,
          )
        : [],
    [data.registrations, nextEvent],
  );
  const nextEventCheckedIn = nextEventRegistrations.filter((registration) =>
    lookups.attendanceByRegistration.has(registration.registration_id),
  ).length;

  const recentRegistrations = useMemo(
    () =>
      [...data.registrations]
        .sort(
          (a, b) =>
            new Date(b.registered_at).getTime() -
            new Date(a.registered_at).getTime(),
        )
        .slice(0, 5),
    [data.registrations],
  );

  const latestAnnouncements = useMemo(
    () =>
      [...data.announcements]
        .sort(
          (a, b) =>
            new Date(b.created_at).getTime() -
            new Date(a.created_at).getTime(),
        )
        .slice(0, 3),
    [data.announcements],
  );

  const latestCheckIn = useMemo(
    () =>
      [...data.attendance].sort(
        (a, b) => new Date(b.time_in).getTime() - new Date(a.time_in).getTime(),
      )[0] ?? null,
    [data.attendance],
  );

  const attendanceRate = percent(
    data.attendance.length,
    data.registrations.length,
  );
  const confirmed = data.registrations.filter(
    (registration) => registration.status === "confirmed",
  ).length;

  const statusLabel = error
    ? "LINK OFFLINE"
    : loading
      ? "CONNECTING"
      : "SYSTEM LIVE";

  return (
    <div className="grid gap-4">
      <section className="hero reveal" style={{ "--delay": "0ms" } as React.CSSProperties}>
        <div className="hero-grid-text">
          <span className="chip neon live">
            <span className={`status-dot ${error ? "offline" : ""}`} />
            {statusLabel}
            <span className="text-[#6d7f72]">/</span>
            NEXUS EVENT OS
          </span>

          <h1 className="hero-title display-title">
            CAMPUS EVENTS,
            <br />
            <span className="gradient-text">SYNCHRONIZED.</span>
          </h1>

          <p className="hero-copy">
            Plan the event. Register the crowd. Scan them in. Every tap flows
            through a single n8n webhook into Supabase — no pages reload, no
            clipboard chaos.
          </p>

          <div className="hero-actions">
            <Link href="/registrations" className="btn btn-primary btn-lg">
              <UserPlusIcon size={17} />
              Register a student
            </Link>
            <Link href="/attendance" className="btn btn-secondary btn-lg">
              <ScanIcon size={17} />
              Open check-in desk
            </Link>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[0.62rem] text-[#65766a]">
            <span className="inline-flex items-center gap-1.5">
              <ServerIcon size={12} className="text-[var(--neon)]" />
              Next.js App Router
            </span>
            <span className="inline-flex items-center gap-1.5">
              <NetworkIcon size={12} className="text-[var(--neon)]" />
              One n8n workflow
            </span>
            <span className="inline-flex items-center gap-1.5">
              <DatabaseIcon size={12} className="text-[var(--neon)]" />
              5 Supabase tables
            </span>
            <span className="inline-flex items-center gap-1.5">
              <QrIcon size={12} className="text-[var(--neon)]" />
              QR attendance
            </span>
          </div>
        </div>

        <div className="hero-side">
          <div>
            <div className="hero-badge-line">
              <span className="hero-next-label">
                <CalendarIcon size={12} className="mr-1.5 inline text-[var(--neon)]" />
                Next on the grid
              </span>
              {nextEvent ? (
                <span className="badge badge-neon">{countdownLabel(nextEvent.date)}</span>
              ) : null}
            </div>

            {loading ? (
              <div className="mt-4 grid gap-2">
                <Skeleton className="h-5 w-4/5" />
                <Skeleton className="h-4 w-3/5" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : nextEvent ? (
              <>
                <h2 className="hero-next-title mt-4">{nextEvent.title}</h2>
                <div className="hero-next-meta">
                  <span>
                    <ClockIcon size={12} />
                    {shortDate(nextEvent.date)}
                  </span>
                  <span>
                    <PinIcon size={12} />
                    {nextEvent.location}
                  </span>
                </div>
                <div className="mt-4">
                  <div className="mb-1.5 flex items-center justify-between text-[0.62rem]">
                    <span className="text-[#7e9083]">
                      {nextEventRegistrations.length} registered
                    </span>
                    <span className="font-mono text-[var(--neon)]">
                      {Math.min(nextEvent.capacity || 100, nextEventRegistrations.length)}
                      /{nextEvent.capacity || 100} seats
                    </span>
                  </div>
                  <div className="progress glow">
                    <span
                      style={{
                        width: `${percent(
                          nextEventRegistrations.length,
                          nextEvent.capacity || 100,
                        )}%`,
                      }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[0.62rem] text-[#75877a]">
                    <span>{nextEventCheckedIn} checked in</span>
                    <Link href="/attendance" className="link-arrow">
                      scan door <ArrowRightIcon size={12} />
                    </Link>
                  </div>
                </div>
              </>
            ) : (
              <div className="mt-5">
                <p className="text-[0.9rem] font-medium">No upcoming events</p>
                <p className="mt-1 text-[0.72rem] leading-relaxed text-[#7f9184]">
                  Create an event first, then n8n can start accepting registrations.
                </p>
                <Link href="/events" className="btn btn-primary btn-sm mt-3">
                  Create event
                </Link>
              </div>
            )}
          </div>

          <div className="hero-mini-flow">
            <span className="live">NEXT.JS</span>
            <span className="dot" />
            <span>N8N</span>
            <span className="dot" />
            <span>SUPABASE</span>
            <span className="ml-auto text-[var(--neon)]">JSON</span>
          </div>

          <div className="hero-orbit" aria-hidden="true" />
        </div>
      </section>

      <div className="ticker reveal" style={{ "--delay": "80ms" } as React.CSSProperties}>
        <div className="ticker-track">
          {[...tickerCopy, ...tickerCopy].map((item, index) => (
            <span className="ticker-item" key={`${item}-${index}`}>
              {item}
            </span>
          ))}
        </div>
      </div>

      {error ? (
        <div className="flex flex-wrap items-start gap-2">
          <div className="min-w-0 flex-1">
            <Banner tone="error">{error}</Banner>
          </div>
          <Button
            tone="secondary"
            size="sm"
            onClick={() => {
              setLoading(true);
              setError(null);
              setReloadKey((key) => key + 1);
            }}
          >
            <RefreshIcon size={14} />
            Retry
          </Button>
        </div>
      ) : null}

      <div className="stat-grid">
        <StatCard
          label="Events"
          value={loading || error ? "—" : data.events.length}
          icon={<CalendarIcon size={17} />}
          foot={loading ? "Reading through n8n" : `${upcoming.length} upcoming`}
          delay={120}
        />
        <StatCard
          label="Participants"
          value={loading || error ? "—" : data.participants.length}
          icon={<UsersIcon size={17} />}
          foot="Campus roster"
          delay={180}
        />
        <StatCard
          label="Registrations"
          value={loading || error ? "—" : data.registrations.length}
          icon={<TicketIcon size={17} />}
          foot={loading ? "—" : `${confirmed} confirmed`}
          delay={240}
        />
        <StatCard
          label="Checked in"
          value={loading || error ? "—" : data.attendance.length}
          icon={<QrIcon size={17} />}
          foot={loading ? "—" : `${attendanceRate}% arrival rate`}
          delay={300}
        />
      </div>

      <div className="dashboard-grid">
        <div className="grid content-start gap-4">
          <Panel className="reveal" hover>
            <div className="panel-head">
              <div>
                <span className="section-label">Focus event</span>
                <h2 className="mt-1 text-xl font-semibold tracking-[-0.03em]">
                  {nextEvent ? nextEvent.title : "Your next event"}
                </h2>
              </div>
              <Link href="/events" className="link-arrow">
                Manage events <ArrowUpRightIcon size={13} />
              </Link>
            </div>

            {loading ? (
              <div className="mt-5 grid gap-3">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            ) : nextEvent ? (
              <div className="mt-4">
                <div className="flex items-start gap-4">
                  <div className="date-tile">
                    <span className="month">{eventDay(nextEvent.date).month}</span>
                    <span className="day">{eventDay(nextEvent.date).day}</span>
                    <span className="weekday">{eventDay(nextEvent.date).weekday}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[0.78rem] leading-relaxed text-[#a4b5a7]">
                      {nextEvent.description || "No description added yet."}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-3">
                      <span className="venue-line">
                        <PinIcon size={13} />
                        {nextEvent.location}
                      </span>
                      <span className="venue-line">
                        <CalendarIcon size={13} />
                        {longDate(nextEvent.date)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                    <p className="stat-label">Registered</p>
                    <p className="mt-1 text-xl font-semibold">{nextEventRegistrations.length}</p>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                    <p className="stat-label">Checked in</p>
                    <p className="mt-1 text-xl font-semibold text-[var(--neon)]">
                      {nextEventCheckedIn}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                    <p className="stat-label">Capacity</p>
                    <p className="mt-1 text-xl font-semibold">{nextEvent.capacity || 100}</p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <Link href="/registrations" className="btn btn-primary btn-sm">
                    <UserPlusIcon size={14} />
                    Register a student
                  </Link>
                  <Link href="/attendance" className="btn btn-secondary btn-sm">
                    <QrIcon size={14} />
                    Check-in desk
                  </Link>
                  <Link href="/announcements" className="btn btn-ghost btn-sm">
                    <MegaphoneIcon size={14} />
                    Announce
                  </Link>
                </div>
              </div>
            ) : (
              <div className="mt-4">
                <EmptyState
                  title="No event on the grid"
                  icon={<CalendarIcon size={22} />}
                  action={
                    <Link href="/events" className="btn btn-primary btn-sm">
                      Create the first event
                    </Link>
                  }
                >
                  Events created in the app are written to Supabase by n8n and will
                  show up here immediately.
                </EmptyState>
              </div>
            )}
          </Panel>

          <Panel className="reveal" hover>
            <div className="panel-head mb-3">
              <div>
                <span className="section-label">Live roster</span>
                <h2 className="mt-1 text-lg font-semibold tracking-[-0.03em]">
                  Recent registrations
                </h2>
              </div>
              <Link href="/registrations" className="link-arrow">
                View all <ArrowRightIcon size={13} />
              </Link>
            </div>

            {loading ? (
              <div className="grid gap-2">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="flex items-center gap-3 py-2">
                    <Skeleton className="h-9 w-9" />
                    <Skeleton className="h-4 flex-1" />
                    <Skeleton className="h-4 w-16" />
                  </div>
                ))}
              </div>
            ) : recentRegistrations.length ? (
              <div className="divide-y divide-white/[0.05]">
                {recentRegistrations.map((registration) => {
                  const participant = lookups.participantById.get(
                    registration.participant_id,
                  );
                  const event = lookups.eventById.get(registration.event_id);
                  const attendance = lookups.attendanceByRegistration.get(
                    registration.registration_id,
                  );

                  return (
                    <div
                      key={registration.registration_id}
                      className="flex items-center gap-3 py-2.5"
                    >
                      <Avatar name={participant?.name ?? "Unknown"} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[0.8rem] font-medium">
                          {participant?.name ?? "Unknown participant"}
                        </p>
                        <p className="truncate text-[0.65rem] text-[#748679]">
                          {event?.title ?? "Unknown event"}
                        </p>
                      </div>
                      <span className="hidden sm:block">
                        <StatusBadge status={registration.status} />
                      </span>
                      <div className="text-right">
                        <p className="font-mono text-[0.58rem] tracking-[0.08em] text-[#b4c4b6]">
                          {registration.pass_code}
                        </p>
                        <p className="mt-0.5 text-[0.56rem] text-[#687a6d]">
                          {attendance ? `in ${timeOnly(attendance.time_in)}` : "not scanned"}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                title="No registrations yet"
                icon={<TicketIcon size={22} />}
              >
                Register a participant to generate the first QR pass.
              </EmptyState>
            )}
          </Panel>
        </div>

        <div className="grid content-start gap-4">
          <Panel className="reveal" hover>
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="section-label">Door pulse</span>
                <h2 className="mt-1 text-lg font-semibold tracking-[-0.03em]">
                  Check-in rate
                </h2>
              </div>
              <span className="grid h-9 w-9 place-items-center rounded-xl border border-[rgba(200,255,61,0.18)] bg-[rgba(200,255,61,0.06)] text-[var(--neon)]">
                <ScanIcon size={16} />
              </span>
            </div>

            <div className="mt-4 flex items-end justify-between gap-3">
              <p className="text-[3rem] font-semibold leading-none tracking-[-0.07em]">
                {loading || error ? "—" : <AnimatedNumber value={attendanceRate} />}
                <span className="ml-1 text-xl text-[var(--neon)]">%</span>
              </p>
              <p className="pb-1 text-right text-[0.63rem] leading-relaxed text-[#7f9184]">
                {data.attendance.length} of {data.registrations.length}
                <br />
                passes scanned
              </p>
            </div>
            <div className="progress glow mt-4">
              <span style={{ width: `${attendanceRate}%` }} />
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span className="status-dot" />
                <span className="font-mono text-[0.57rem] uppercase tracking-[0.1em] text-[#849687]">
                  {latestCheckIn ? `Last scan at ${timeOnly(latestCheckIn.time_in)}` : "Awaiting first scan"}
                </span>
              </div>
              <Link href="/attendance" className="link-arrow">
                Open <ArrowRightIcon size={12} />
              </Link>
            </div>
          </Panel>

          <Panel className="reveal" hover>
            <div className="panel-head mb-3">
              <div>
                <span className="section-label">Broadcast</span>
                <h2 className="mt-1 text-lg font-semibold tracking-[-0.03em]">
                  Announcements
                </h2>
              </div>
              <Link href="/announcements" className="link-arrow">
                All <ArrowRightIcon size={13} />
              </Link>
            </div>

            {loading ? (
              <div className="grid gap-2">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            ) : latestAnnouncements.length ? (
              <div className="grid gap-2">
                {latestAnnouncements.map((announcement) => {
                  const event = lookups.eventById.get(announcement.event_id);
                  return (
                    <div
                      key={announcement.announcement_id}
                      className="rounded-xl border border-white/[0.06] bg-white/[0.018] p-3 transition hover:border-[rgba(200,255,61,0.18)]"
                    >
                      <div className="flex items-start gap-2">
                        <MegaphoneIcon size={14} className="mt-0.5 shrink-0 text-[var(--neon)]" />
                        <div className="min-w-0">
                          <p className="line-clamp-2 text-[0.74rem] leading-relaxed text-[#b5c5b7]">
                            {announcement.message}
                          </p>
                          <p className="mt-1 truncate text-[0.6rem] text-[#6f8173]">
                            {event?.title ?? "Unknown event"} · {relativeTime(announcement.created_at)}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState title="No announcements yet" icon={<MailIcon size={20} />}>
                Post an update for an event from the announcements screen.
              </EmptyState>
            )}
          </Panel>

          <Panel className="reveal" hover>
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="section-label">Data pipeline</span>
                <h2 className="mt-1 text-lg font-semibold tracking-[-0.03em]">
                  One webhook. Five tables.
                </h2>
              </div>
              <Link href="/architecture" className="icon-btn" aria-label="Open architecture">
                <NetworkIcon size={16} />
              </Link>
            </div>

            <div className="mt-4 grid gap-2">
              {[
                {
                  label: "Next.js client",
                  hint: "fetch() → POST JSON",
                  icon: <ServerIcon size={14} />,
                },
                {
                  label: "n8n webhook",
                  hint: "validate → route → Supabase",
                  icon: <NetworkIcon size={14} />,
                },
                {
                  label: "Supabase",
                  hint: "PostgreSQL · 5 relational tables",
                  icon: <DatabaseIcon size={14} />,
                },
              ].map((node, index) => (
                <div key={node.label} className="flex items-center gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[rgba(200,255,61,0.16)] bg-[rgba(200,255,61,0.045)] text-[var(--neon)]">
                    {node.icon}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[0.72rem] font-medium">{node.label}</p>
                    <p className="truncate text-[0.6rem] text-[#6f8174]">{node.hint}</p>
                  </div>
                  {index < 2 ? (
                    <span className="ml-auto font-mono text-[0.55rem] text-[#4f6154]">
                      0{index + 1} →
                    </span>
                  ) : (
                    <span className="ml-auto font-mono text-[0.55rem] text-[var(--neon)]">
                      JSON
                    </span>
                  )}
                </div>
              ))}
            </div>

            <Link href="/architecture" className="link-arrow mt-4 inline-flex">
              See the full architecture <ArrowRightIcon size={13} />
            </Link>
          </Panel>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[0.6rem] text-[#5e6d63]">
        <span className="inline-flex items-center gap-1.5">
          <CheckCircleIcon size={12} className="text-[var(--neon)]" />
          Data loaded through the same n8n webhook used by every CRUD screen.
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono uppercase tracking-[0.08em]">
          <SparklesIcon size={12} className="text-[var(--neon)]" />
          Build · {new Date().getFullYear()}
        </span>
      </div>
    </div>
  );
}
