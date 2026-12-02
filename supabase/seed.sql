-- Optional demo rows for NEXUS Event OS.
-- Run AFTER schema.sql. Safe to re-run because primary keys are fixed.

insert into public.events (event_id, title, date, location, description, capacity)
values
  (
    '11111111-1111-4111-8111-111111111111',
    'Neon Nights: Campus Music Fest',
    '2026-12-12',
    'Grand Auditorium',
    'Three student bands, a neon light show, and a late-night food yard. Bring your QR pass for fast entry.',
    180
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    'AI Builders Summit',
    '2027-01-16',
    'Innovation Lab 4',
    'A hands-on afternoon of AI prototypes, lightning talks, and a builder showcase.',
    90
  ),
  (
    '33333333-3333-4333-8333-333333333333',
    'Sunrise Campus Run',
    '2026-12-06',
    'Main Oval',
    'A 5K campus loop with hydration stations and a finish-line breakfast.',
    120
  )
on conflict do nothing;

insert into public.participants (participant_id, name, email)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Maya Santos', 'maya.santos@campus.edu'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Leo Reyes', 'leo.reyes@campus.edu'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Ana Cruz', 'ana.cruz@campus.edu'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'Ben Villanueva', 'ben.villanueva@campus.edu')
on conflict do nothing;

insert into public.registrations
  (registration_id, event_id, participant_id, pass_code, status, notes)
values
  (
    'f1111111-1111-4111-8111-111111111111',
    '11111111-1111-4111-8111-111111111111',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'NX-8F2A91C4',
    'confirmed',
    'Seeded for the live demo'
  ),
  (
    'f2222222-2222-4222-8222-222222222222',
    '11111111-1111-4111-8111-111111111111',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'NX-4B7D20E1',
    'confirmed',
    'Seeded for the live demo'
  ),
  (
    'f3333333-3333-4333-8333-333333333333',
    '22222222-2222-4222-8222-222222222222',
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'NX-9C3E55A7',
    'confirmed',
    'Seeded for the live demo'
  ),
  (
    'f4444444-4444-4444-8444-444444444444',
    '33333333-3333-4333-8333-333333333333',
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    'NX-2D6F81B9',
    'confirmed',
    'Seeded for the live demo'
  )
on conflict do nothing;

insert into public.attendance (attendance_id, registration_id, time_in)
select
  'e1111111-1111-4111-8111-111111111111',
  'f1111111-1111-4111-8111-111111111111',
  now() - interval '35 minutes'
where exists (
  select 1
  from public.registrations
  where registration_id = 'f1111111-1111-4111-8111-111111111111'
)
on conflict do nothing;

insert into public.announcements (announcement_id, event_id, message)
values
  (
    'a1111111-1111-4111-8111-111111111111',
    '11111111-1111-4111-8111-111111111111',
    'Doors open at 5:30 PM. Bring your student ID and your NEXUS QR pass.'
  ),
  (
    'a2222222-2222-4333-8222-222222222222',
    '22222222-2222-4222-8222-222222222222',
    'Workshop tracks are posted. Bring a laptop if you want to build along.'
  ),
  (
    'a3333333-3333-4333-8333-333333333333',
    '33333333-3333-4333-8333-333333333333',
    'Meet at the Main Oval at 5:15 AM. Hydration stations are available on site.'
  )
on conflict do nothing;
