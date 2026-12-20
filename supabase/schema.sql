-- Learning Hub database: two tables, each row belongs to one user.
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
