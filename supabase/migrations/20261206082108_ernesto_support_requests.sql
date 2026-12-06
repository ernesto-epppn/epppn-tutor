create table if not exists public.ernesto_support_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  email text not null,
  subject text not null check (char_length(subject) between 1 and 120),
  message text not null check (char_length(message) between 10 and 4000),
  status text not null default 'open' check (status in ('open','resolved')),
  created_at timestamptz not null default now()
);
alter table public.ernesto_support_requests enable row level security;
revoke all on table public.ernesto_support_requests from public, anon, authenticated;
grant select, insert, update on table public.ernesto_support_requests to service_role;
create index if not exists ernesto_support_requests_created_idx on public.ernesto_support_requests (created_at desc);
create index if not exists ernesto_support_requests_user_idx on public.ernesto_support_requests (user_id, created_at desc);
