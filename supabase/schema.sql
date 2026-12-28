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

-- ── Fitness module (added 23 Dec 2026) ──────────────────────────────────────
-- Plans: every exercise, meal or food is one row, grouped by plan and section. All editable in the app.
create table if not exists public.fitness_items (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  grp        text not null check (grp in ('workout', 'nutrition')),
  plan       text not null,              -- e.g. "Strength plan", "Daily meals"
  section    text not null default '',   -- e.g. "Friday – Upper body", "Breakfast"
  sort       int  not null default 0,
  name       text not null default '',   -- exercise, meal or food
  target     text not null default '',   -- sets × reps, amount, kcal
  note       text not null default '',   -- why / tip / benefit
  updated_at timestamptz not null default now()
);

-- What I lifted or ran on a given day.
create table if not exists public.workout_log (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  logged_on   date not null default current_date,
  exercise    text not null,
  sets        int,
  reps        int,
  weight_kg   numeric(6,2),
  distance_km numeric(6,2),
  minutes     numeric(6,1),
  note        text not null default '',
  created_at  timestamptz not null default now()
);

-- Morning body weight.
create table if not exists public.body_log (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  logged_on  date not null default current_date,
  weight_kg  numeric(5,2) not null,
  note       text not null default '',
  created_at timestamptz not null default now()
);

alter table public.fitness_items enable row level security;
alter table public.workout_log   enable row level security;
alter table public.body_log      enable row level security;

drop policy if exists "own fitness items" on public.fitness_items;
create policy "own fitness items" on public.fitness_items
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own workout log" on public.workout_log;
create policy "own workout log" on public.workout_log
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own body log" on public.body_log;
create policy "own body log" on public.body_log
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.fitness_items, public.workout_log, public.body_log to authenticated;

-- ── Set log (added 23 Dec 2026) ─────────────────────────────────────────────
-- One row per exercise per session, like a spreadsheet line: up to 5 sets of kg × reps, and a remark.
create table if not exists public.set_log (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  logged_on  date not null default current_date,
  session    text not null default '',   -- e.g. "Push day"
  sort       int  not null default 0,
  exercise   text not null,
  sets       jsonb not null default '[]', -- [{"kg": 20, "reps": 10}, …] up to 5
  remark     text not null default '',
  created_at timestamptz not null default now()
);

alter table public.set_log enable row level security;
drop policy if exists "own set log" on public.set_log;
create policy "own set log" on public.set_log
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.set_log to authenticated;

-- ── Plan order (added 23 Dec 2026) ──────────────────────────────────────────
alter table public.fitness_items add column if not exists plan_sort int not null default 100;

-- ── Private learning content (added 28 Dec 2026) ────────────────────────────
-- Topics, tracks, projects and maps that must not be in the public repo (e.g. QuoteDesk and my
-- interview answers), plus my edits to any topic or step. A row here replaces the bundled file with the same id.
create table if not exists public.content_items (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id         text not null,               -- e.g. "topic:qd-story", "track:QD", "project:quotedesk", "map:quotedesk"
  kind       text not null check (kind in ('track', 'topic', 'project', 'map')),
  sort       int not null default 100,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.content_items enable row level security;
drop policy if exists "own content" on public.content_items;
create policy "own content" on public.content_items
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.content_items to authenticated;

-- ── German practice (added 28 Dec 2026) ─────────────────────────────────────
-- Lessons come from my practice book (English → German sentences, grammar boxes, tense drills); I can edit them.
create table if not exists public.german_lessons (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id         text not null,                -- e.g. "A1-01", "G1", "D01"
  kind       text not null check (kind in ('lesson', 'box', 'drill')),
  level      text not null default '',
  sort       int not null default 0,
  title      text not null default '',
  data       jsonb not null,               -- meta, grammar, words, sentences [{id, en, de}], …
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
-- Every answer I write: kept so I can review mistakes, edit or delete them.
create table if not exists public.german_attempts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lesson_id   text not null,
  sentence_id text not null default '',
  mode        text not null default 'practice' check (mode in ('practice', 'test', 'review', 'drill')),
  prompt      text not null default '',     -- the English sentence (or drill task)
  answer      text not null default '',     -- what I wrote in German
  correct     boolean,
  feedback    text not null default '',     -- AI explanation, if I asked for it
  created_at  timestamptz not null default now()
);
create index if not exists german_attempts_user_time on public.german_attempts (user_id, created_at desc);
alter table public.german_lessons  enable row level security;
alter table public.german_attempts enable row level security;
drop policy if exists "own german lessons" on public.german_lessons;
create policy "own german lessons" on public.german_lessons
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own german attempts" on public.german_attempts;
create policy "own german attempts" on public.german_attempts
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.german_lessons, public.german_attempts to authenticated;
