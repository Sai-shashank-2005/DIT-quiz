-- Sanitized realtime signal table for instant Host Run Console updates
-- (roster joins/edits, answer submissions, and run state transitions) without exposing PII.

create table if not exists public.quiz_run_signals (
  run_id text primary key references public.quiz_runs(id) on delete cascade,
  roster_version bigint not null default 0,
  activity_version bigint not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.quiz_run_signals enable row level security;

drop policy if exists "Read sanitized run signals" on public.quiz_run_signals;
create policy "Read sanitized run signals"
  on public.quiz_run_signals
  for select
  to anon, authenticated
  using (true);

grant select on public.quiz_run_signals to anon, authenticated;
grant all privileges on public.quiz_run_signals to service_role;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'quiz_run_signals'
  ) then
    alter publication supabase_realtime add table public.quiz_run_signals;
  end if;
end $$;

create or replace function public.trg_sync_run_signal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_run_id text;
begin
  v_run_id := coalesce(new.run_id, old.run_id);
  if v_run_id is null then
    return null;
  end if;

  if tg_op = 'DELETE' and not exists (select 1 from public.quiz_runs where id = v_run_id) then
    return null;
  end if;

  if tg_table_name = 'quiz_run_students' then
    insert into public.quiz_run_signals (run_id, roster_version, activity_version, updated_at)
    values (v_run_id, 1, 0, clock_timestamp())
    on conflict (run_id) do update
      set roster_version = public.quiz_run_signals.roster_version + 1,
          updated_at = clock_timestamp();
  elsif tg_table_name = 'quiz_answers' then
    insert into public.quiz_run_signals (run_id, roster_version, activity_version, updated_at)
    values (v_run_id, 0, 1, clock_timestamp())
    on conflict (run_id) do update
      set activity_version = public.quiz_run_signals.activity_version + 1,
          updated_at = clock_timestamp();
  end if;

  return null;
end;
$$;

create or replace function public.trg_init_run_signal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.quiz_run_signals (run_id, roster_version, activity_version, updated_at)
  values (new.id, 0, 0, clock_timestamp())
  on conflict (run_id) do update
    set updated_at = clock_timestamp();
  return null;
end;
$$;

drop trigger if exists trg_quiz_run_students_signal on public.quiz_run_students;
create trigger trg_quiz_run_students_signal
  after insert or update or delete on public.quiz_run_students
  for each row execute function public.trg_sync_run_signal();

drop trigger if exists trg_quiz_answers_signal on public.quiz_answers;
create trigger trg_quiz_answers_signal
  after insert or update or delete on public.quiz_answers
  for each row execute function public.trg_sync_run_signal();

drop trigger if exists trg_quiz_runs_signal on public.quiz_runs;
create trigger trg_quiz_runs_signal
  after insert or update of state, revision, leaderboard_mode, roster_locked on public.quiz_runs
  for each row execute function public.trg_init_run_signal();

insert into public.quiz_run_signals (run_id)
select id from public.quiz_runs
on conflict (run_id) do nothing;
