-- Level Up database: two tables, each row belongs to one user.
-- Run this once in Supabase: Dashboard → SQL Editor → New query → paste → Run.

-- Which topics and project steps are done.
create table if not exists public.progress (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id    text not null,              -- e.g. "topic:a1-python-env" or "step:p1:repo"
  done       boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

-- My notes for each topic or project step.
create table if not exists public.notes (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id    text not null,
  body       text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

-- Row-level security: the database itself refuses any row that is not yours.
alter table public.progress enable row level security;
alter table public.notes    enable row level security;

create policy "own progress" on public.progress
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "own notes" on public.notes
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Allow logged-in users to use the tables at all (the policies above then limit them to their own rows).
grant select, insert, update, delete on public.progress, public.notes to authenticated;

-- ── Jobs module (added 23 Dec 2026) ─────────────────────────────────────────
-- One row per job application. The radar fields come from the import; status and my_note are edited in the app.
create table if not exists public.jobs (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id         text not null,               -- e.g. "2026-12-01-example-company-data-engineer"
  applied_on date,
  company    text not null default '',
  role       text not null default '',
  city       text not null default '',
  mode       text not null default '',
  status     text not null default 'Applied',
  match      int,
  contact    text not null default '',
  email      text not null default '',
  phone      text not null default '',
  jd         text not null default '',
  fit        text not null default '',
  gaps       text not null default '',
  link       text not null default '',
  radar_note text not null default '',   -- the note written when the application was made
  interviews text not null default '',
  my_note    text not null default '',   -- my own notes, edited in the app
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.jobs enable row level security;

create policy "own jobs" on public.jobs
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.jobs to authenticated;
