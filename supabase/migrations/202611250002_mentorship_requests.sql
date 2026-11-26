create table if not exists public.mentorship_requests (
 id uuid primary key default gen_random_uuid(),
 name text not null check (char_length(name) between 2 and 120),
 email text not null unique check (char_length(email) <= 254),
 phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
 birth_date date not null,
 church text not null default '',
 details jsonb not null default '{}'::jsonb,
 consent_at timestamptz not null default now(),
 created_at timestamptz not null default now()
);
alter table public.mentorship_requests enable row level security;
revoke all on public.mentorship_requests from anon, authenticated;
grant all on public.mentorship_requests to service_role;
