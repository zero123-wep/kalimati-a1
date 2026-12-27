-- Kalimati A1 — stage 4 / migration 1: schema
-- Content tables are public read-only; every progress table is per-user.
-- No service_role anywhere in this repository.

begin;

create extension if not exists pgcrypto;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ── per-user tables ───────────────────────────────────────────────────────────

create table if not exists public.profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  locale       text not null default 'ar',
  level        text not null default 'A1',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint profiles_display_name_len check (char_length(coalesce(display_name, '')) <= 80),
  constraint profiles_locale_len check (char_length(locale) between 2 and 8),
  constraint profiles_level_len check (char_length(level) between 1 and 8)
);

create table if not exists public.user_settings (
  user_id               uuid primary key references auth.users(id) on delete cascade,
  daily_goal_words      integer not null default 10  check (daily_goal_words between 1 and 200),
  session_minutes       integer not null default 15  check (session_minutes between 1 and 180),
  theme                 text    not null default 'auto' check (theme in ('auto', 'light', 'dark')),
  sound_enabled         boolean not null default true,
  notifications_enabled boolean not null default false,
  extra                 jsonb   not null default '{}'::jsonb,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create table if not exists public.user_word_progress (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  word_id          text not null,
  mastery_state    text not null default 'new'
                   check (mastery_state in ('new', 'learning', 'review', 'mastered')),
  last_reviewed_at timestamptz,
  next_review_at   timestamptz,
  attempts         integer not null default 0 check (attempts >= 0),
  correct          integer not null default 0 check (correct >= 0),
  score            numeric(5,2) not null default 0 check (score >= 0 and score <= 100),
  history          jsonb not null default '[]'::jsonb,
  rev              bigint not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (user_id, word_id),
  constraint uwp_correct_le_attempts check (correct <= attempts),
  constraint uwp_word_id_len check (char_length(word_id) between 1 and 64)
);

create table if not exists public.study_sessions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at   timestamptz,
  kind       text not null default 'study'
             check (kind in ('study', 'review', 'lesson', 'skill', 'conversation', 'test')),
  summary    jsonb not null default '{}'::jsonb,
  score      numeric(5,2) check (score is null or (score >= 0 and score <= 100)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sessions_end_after_start check (ended_at is null or ended_at >= started_at)
);

create table if not exists public.exercise_attempts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  exercise_id text not null,
  lesson_id   text,
  answer      jsonb not null default '{}'::jsonb,
  is_correct  boolean not null default false,
  elapsed_ms  integer check (elapsed_ms is null or elapsed_ms >= 0),
  error_kind  text,
  attempted_at timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint attempts_exercise_id_len check (char_length(exercise_id) between 1 and 64)
);

create table if not exists public.lesson_progress (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  lesson_id    text not null,
  status       text not null default 'locked'
               check (status in ('locked', 'available', 'in_progress', 'completed')),
  score        numeric(5,2) check (score is null or (score >= 0 and score <= 100)),
  completed_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, lesson_id),
  constraint lesson_progress_lesson_id_len check (char_length(lesson_id) between 1 and 64)
);

create table if not exists public.conversation_history (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  topic      text,
  messages   jsonb not null default '[]'::jsonb,
  evaluation jsonb,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sync_metadata (
  user_id         uuid not null references auth.users(id) on delete cascade,
  device_id       text not null,
  client_version  text,
  last_synced_at  timestamptz,
  schema_version  integer not null default 1 check (schema_version >= 1),
  conflict_flags  jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (user_id, device_id),
  constraint sync_device_id_len check (char_length(device_id) between 1 and 128)
);

-- ── public content tables (read-only for clients) ─────────────────────────────

create table if not exists public.words (
  word_id    text primary key,
  unit_id    text,
  en         text not null,
  ar         text not null,
  pos        text,
  example_en text,
  example_ar text,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.lessons (
  lesson_id  text primary key,
  unit_id    text,
  title_ar   text,
  title_en   text,
  sort_order integer not null default 0,
  content    jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.exercises (
  exercise_id text primary key,
  lesson_id   text references public.lessons(lesson_id) on delete cascade,
  kind        text,
  payload     jsonb not null default '{}'::jsonb,
  sort_order  integer not null default 0,
  updated_at  timestamptz not null default now()
);

-- ── indexes ───────────────────────────────────────────────────────────────────

create index if not exists idx_uwp_user_next     on public.user_word_progress (user_id, next_review_at);
create index if not exists idx_uwp_user_state    on public.user_word_progress (user_id, mastery_state);
create index if not exists idx_sessions_user_start on public.study_sessions (user_id, started_at desc);
create index if not exists idx_attempts_user_time on public.exercise_attempts (user_id, attempted_at desc);
create index if not exists idx_attempts_user_ex   on public.exercise_attempts (user_id, exercise_id);
create index if not exists idx_lp_user_status     on public.lesson_progress (user_id, status);
create index if not exists idx_conv_user_created  on public.conversation_history (user_id, created_at desc);
create index if not exists idx_words_unit         on public.words (unit_id, sort_order);
create index if not exists idx_lessons_unit       on public.lessons (unit_id, sort_order);
create index if not exists idx_exercises_lesson   on public.exercises (lesson_id, sort_order);

-- ── updated_at triggers ───────────────────────────────────────────────────────

do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'user_settings', 'user_word_progress', 'study_sessions',
    'exercise_attempts', 'lesson_progress', 'conversation_history', 'sync_metadata',
    'words', 'lessons', 'exercises'
  ]
  loop
    execute format('drop trigger if exists trg_%s_touch on public.%I', t, t);
    execute format('create trigger trg_%s_touch before update on public.%I
                    for each row execute function public.touch_updated_at()', t, t);
  end loop;
end;
$$;

-- ── a profile and settings row for every new account ──────────────────────────

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (user_id, display_name)
  values (new.id, nullif(coalesce(new.raw_user_meta_data->>'display_name',
                                   split_part(coalesce(new.email, ''), '@', 1)), ''))
  on conflict (user_id) do nothing;

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

commit;
