-- Which projects already have their rooms in a given Nexconn app (moving to a new app key
-- recreates rooms once per project; re-running the move skips finished projects).
create table if not exists public.room_migrations (
  project_id uuid not null references public.projects (id) on delete cascade,
  app_key text not null check (char_length(app_key) between 1 and 64),
  done_at timestamptz not null default now(),
  primary key (project_id, app_key)
);
alter table public.room_migrations enable row level security;
revoke all on public.room_migrations from anon, authenticated;
