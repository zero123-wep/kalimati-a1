-- Kalimati A1 — stage 4 / migration 2: RLS, ownership policies, grants
-- Every exposed table gets RLS before it holds a row. Content is public read-only.

begin;

alter table public.profiles             enable row level security;
alter table public.user_settings        enable row level security;
alter table public.user_word_progress   enable row level security;
alter table public.study_sessions       enable row level security;
alter table public.exercise_attempts    enable row level security;
alter table public.lesson_progress      enable row level security;
alter table public.conversation_history enable row level security;
alter table public.sync_metadata        enable row level security;
alter table public.words                enable row level security;
alter table public.lessons              enable row level security;
alter table public.exercises            enable row level security;

revoke all on all tables in schema public from anon;

grant select on public.words, public.lessons, public.exercises to anon, authenticated;
grant select, insert, update, delete on
  public.profiles, public.user_settings, public.user_word_progress, public.study_sessions,
  public.exercise_attempts, public.lesson_progress, public.conversation_history, public.sync_metadata
  to authenticated;

-- content: readable by anyone, writable only by migrations/service paths
drop policy if exists words_read on public.words;
create policy words_read on public.words for select to anon, authenticated using (true);
drop policy if exists lessons_read on public.lessons;
create policy lessons_read on public.lessons for select to anon, authenticated using (true);
drop policy if exists exercises_read on public.exercises;
create policy exercises_read on public.exercises for select to anon, authenticated using (true);

-- ownership policies: one block per table, generated so nothing is missed
do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'user_settings', 'user_word_progress', 'study_sessions',
    'exercise_attempts', 'lesson_progress', 'conversation_history', 'sync_metadata'
  ]
  loop
    execute format('drop policy if exists %I_select_own on public.%I', t, t);
    execute format('create policy %I_select_own on public.%I for select to authenticated using (auth.uid() = user_id)', t, t);

    execute format('drop policy if exists %I_insert_own on public.%I', t, t);
    execute format('create policy %I_insert_own on public.%I for insert to authenticated with check (auth.uid() = user_id)', t, t);

    execute format('drop policy if exists %I_update_own on public.%I', t, t);
    execute format('create policy %I_update_own on public.%I for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)', t, t);

    execute format('drop policy if exists %I_delete_own on public.%I', t, t);
    execute format('create policy %I_delete_own on public.%I for delete to authenticated using (auth.uid() = user_id)', t, t);
  end loop;
end;
$$;

-- guard: refuse to finish if any public table still has RLS off
do $$
declare r record;
begin
  for r in
    select c.relname
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
  loop
    raise exception 'RLS missing on public.%', r.relname;
  end loop;
end;
$$;

commit;
