-- NEXUS Event OS — WS101 Final Project
-- Supabase → SQL Editor → New query → paste → Run
--
-- This is a demo reset script: it drops the app tables first so the schema can
-- be re-run safely while practicing the live demo. Do not run it on data you
-- need to keep.
--
-- Five required tables:
--   events, participants, registrations, attendance, announcements

create extension if not exists "pgcrypto";

-- Clean slate (also removes the old Campus Club Hub tables if present)
drop table if exists public.attendance cascade;
drop table if exists public.announcements cascade;
drop table if exists public.registrations cascade;
drop table if exists public.events cascade;
drop table if exists public.participants cascade;
drop table if exists public.members cascade;
drop table if exists public.clubs cascade;

-- 1) Events
create table public.events (
  event_id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  date date not null,
  location text not null check (length(trim(location)) > 0),
  description text not null default '',
  capacity integer not null default 100 check (capacity > 0),
  created_at timestamptz not null default now()
);

-- 2) Participants
create table public.participants (
  participant_id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  email text not null unique check (email = lower(email)),
  created_at timestamptz not null default now()
);

-- 3) Registrations (a participant's pass for one event)
create table public.registrations (
  registration_id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (event_id) on delete cascade,
  participant_id uuid not null references public.participants (participant_id) on delete cascade,
  pass_code text not null unique
    default ('NX-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  status text not null default 'confirmed'
    check (status in ('confirmed', 'waitlisted', 'cancelled')),
  notes text not null default '',
  registered_at timestamptz not null default now(),
  unique (event_id, participant_id)
);

-- 4) Attendance (one check-in per registration)
create table public.attendance (
  attendance_id uuid primary key default gen_random_uuid(),
  registration_id uuid not null unique
    references public.registrations (registration_id) on delete cascade,
  time_in timestamptz not null default now()
);

-- 5) Announcements (belong to an event)
create table public.announcements (
  announcement_id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (event_id) on delete cascade,
  message text not null check (length(trim(message)) > 0),
  created_at timestamptz not null default now()
);

create index events_date_idx on public.events (date);
create index registrations_event_id_idx on public.registrations (event_id);
create index registrations_participant_id_idx on public.registrations (participant_id);
create index registrations_status_idx on public.registrations (status);
create index announcements_event_id_idx on public.announcements (event_id);
create index announcements_created_at_idx on public.announcements (created_at desc);

-- Row-level security is on. n8n should use the service_role key, which
-- bypasses RLS. The permissive policies below also make the demo work if the
-- credential is switched to the anon key later.
alter table public.events enable row level security;
alter table public.participants enable row level security;
alter table public.registrations enable row level security;
alter table public.attendance enable row level security;
alter table public.announcements enable row level security;

create policy nexus_events_crud on public.events
  for all using (true) with check (true);
create policy nexus_participants_crud on public.participants
  for all using (true) with check (true);
create policy nexus_registrations_crud on public.registrations
  for all using (true) with check (true);
create policy nexus_attendance_crud on public.attendance
  for all using (true) with check (true);
create policy nexus_announcements_crud on public.announcements
  for all using (true) with check (true);

-- Handy view for the Supabase Table Editor / architecture discussion.
create or replace view public.attendance_detail as
select
  a.attendance_id,
  a.time_in,
  r.registration_id,
  r.pass_code,
  r.status as registration_status,
  p.participant_id,
  p.name as participant_name,
  p.email as participant_email,
  e.event_id,
  e.title as event_title,
  e.date as event_date,
  e.location as event_location
from public.attendance a
join public.registrations r on r.registration_id = a.registration_id
join public.participants p on p.participant_id = r.participant_id
join public.events e on e.event_id = r.event_id;

grant select on public.attendance_detail to anon, authenticated;
