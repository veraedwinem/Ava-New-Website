create table if not exists public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_slug text not null,
  name text not null check (char_length(name) between 2 and 120),
  email text not null check (char_length(email) <= 254),
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  church text not null check (char_length(church) between 2 and 160),
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique(event_slug, email)
);
create index if not exists event_registrations_event_created on public.event_registrations(event_slug, created_at desc);
alter table public.event_registrations enable row level security;
revoke all on public.event_registrations from anon, authenticated;
grant all on public.event_registrations to service_role;
-- Only server endpoints use the service role; no public SELECT/INSERT policies.
