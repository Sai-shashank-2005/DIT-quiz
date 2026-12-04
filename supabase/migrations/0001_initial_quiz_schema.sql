-- DIT Live Quiz PostgreSQL Schema, RLS, Realtime, and Atomic RPCs

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Core Quiz & Version Tables (server-only via RLS)
-- ---------------------------------------------------------------------------

create table if not exists public.quizzes (
  id text primary key,
  title text not null,
  owner_uid uuid not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  revision integer not null default 0,
  current_version_id text,
  draft_question_count integer not null default 0,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_quizzes_owner_created
  on public.quizzes (owner_uid, created_at desc);

create table if not exists public.quiz_draft_questions (
  quiz_id text not null references public.quizzes(id) on delete cascade,
  id text not null,
  sort_order integer not null,
  external_id text,
  prompt text not null,
  options jsonb not null,
  correct_option_id text not null check (correct_option_id in ('A', 'B', 'C', 'D')),
  duration_sec integer,
  points integer,
  explanation text,
  primary key (quiz_id, id)
);

create index if not exists idx_quiz_draft_questions_order
  on public.quiz_draft_questions (quiz_id, sort_order asc);

create table if not exists public.quiz_import_previews (
  id text primary key,
  quiz_id text not null references public.quizzes(id) on delete cascade,
  file_name text not null,
  checksum text not null,
  rows jsonb not null,
  warnings jsonb not null default '[]'::jsonb,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create table if not exists public.quiz_versions (
  id text primary key,
  quiz_id text not null references public.quizzes(id) on delete cascade,
  question_count integer not null,
  ordered_question_ids jsonb not null,
  content_hash text not null,
  created_by uuid not null,
  published_at timestamptz not null default now()
);

create index if not exists idx_quiz_versions_quiz_published
  on public.quiz_versions (quiz_id, published_at desc);

create table if not exists public.quiz_version_questions (
  version_id text not null references public.quiz_versions(id) on delete cascade,
  id text not null,
  quiz_id text not null references public.quizzes(id) on delete cascade,
  sort_order integer not null,
  prompt text not null,
  options jsonb not null,
  correct_option_id text not null check (correct_option_id in ('A', 'B', 'C', 'D')),
  duration_sec integer not null,
  points integer not null,
  explanation text,
  primary key (version_id, id)
);

-- ---------------------------------------------------------------------------
-- 2. Live Run, Token, Roster, Round & Answer Tables (server-only via RLS)
-- ---------------------------------------------------------------------------

create table if not exists public.quiz_runs (
  id text primary key,
  quiz_id text not null references public.quizzes(id) on delete cascade,
  version_id text not null references public.quiz_versions(id),
  state text not null default 'lobby' check (state in ('lobby', 'question_open', 'question_closed', 'ended', 'cancelled')),
  revision integer not null default 0,
  question_index integer not null default -1,
  question_count integer not null,
  active_round_id text,
  opens_at timestamptz,
  closes_at timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  roster_locked boolean not null default false,
  settings_snapshot jsonb not null default '{}'::jsonb,
  leaderboard_mode text not null default 'hidden' check (leaderboard_mode in ('hidden', 'live', 'final')),
  publication_revision integer not null default 0,
  active_token_hash text,
  admin_join_url text not null default '',
  created_by uuid not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_quiz_runs_quiz_created
  on public.quiz_runs (quiz_id, created_at desc);

create table if not exists public.quiz_join_tokens (
  token_hash text primary key,
  quiz_id text not null references public.quizzes(id) on delete cascade,
  run_id text not null references public.quiz_runs(id) on delete cascade,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_quiz_join_tokens_quiz
  on public.quiz_join_tokens (quiz_id);

create table if not exists public.quiz_run_students (
  run_id text not null references public.quiz_runs(id) on delete cascade,
  uid text not null,
  quiz_id text not null references public.quizzes(id) on delete cascade,
  public_student_id text not null,
  display_name text not null,
  team_number integer not null check (team_number between 1 and 10),
  status text not null default 'active' check (status in ('active', 'removed')),
  acknowledged_rules boolean not null default true,
  joined_at timestamptz not null default now(),
  question_order jsonb,
  current_step_index integer not null default 0,
  current_step_opens_at timestamptz,
  current_step_closes_at timestamptz,
  completed_at timestamptz,
  total_points integer not null default 0,
  correct_count integer not null default 0,
  answered_count integer not null default 0,
  stats_updated_at timestamptz not null default now(),
  primary key (run_id, uid)
);

create index if not exists idx_quiz_run_students_joined
  on public.quiz_run_students (run_id, joined_at asc);

create table if not exists public.quiz_rounds (
  run_id text not null references public.quiz_runs(id) on delete cascade,
  id text not null,
  quiz_id text not null references public.quizzes(id) on delete cascade,
  question_id text not null,
  round_index integer not null,
  opened_at timestamptz not null default now(),
  scheduled_closes_at timestamptz,
  effective_closed_at timestamptz,
  status text not null default 'open' check (status in ('open', 'closed')),
  primary key (run_id, id)
);

create index if not exists idx_quiz_rounds_index
  on public.quiz_rounds (run_id, round_index asc);

create table if not exists public.quiz_answers (
  run_id text not null,
  round_id text not null,
  student_uid text not null,
  quiz_id text not null references public.quizzes(id) on delete cascade,
  question_id text,
  shuffled_step_index integer,
  selected_option_id text not null check (selected_option_id in ('A', 'B', 'C', 'D')),
  is_correct boolean not null,
  awarded_points integer not null,
  base_points integer not null default 0,
  time_bonus integer not null default 0,
  response_time_ms integer not null default 0,
  team_number integer not null,
  request_id text not null,
  received_at timestamptz not null default now(),
  primary key (run_id, round_id, student_uid),
  foreign key (run_id, round_id) references public.quiz_rounds(run_id, id) on delete cascade
);

create index if not exists idx_quiz_answers_student
  on public.quiz_answers (run_id, student_uid);

create table if not exists public.quiz_control_requests (
  run_id text not null references public.quiz_runs(id) on delete cascade,
  request_id text not null,
  action text not null,
  revision integer not null,
  state text not null,
  leaderboard_mode text not null,
  created_at timestamptz not null default now(),
  primary key (run_id, request_id)
);

create table if not exists public.quiz_audit_logs (
  id bigserial primary key,
  run_id text not null references public.quiz_runs(id) on delete cascade,
  actor_uid uuid not null,
  action text not null,
  revision integer not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 3. Sanitized Realtime Projection Tables
-- ---------------------------------------------------------------------------

create table if not exists public.quiz_views (
  run_id text primary key references public.quiz_runs(id) on delete cascade,
  quiz_id text not null,
  title text not null,
  state text not null,
  revision integer not null default 0,
  question_index integer not null default -1,
  question_count integer not null default 0,
  opens_at timestamptz,
  closes_at timestamptz,
  active_round_id text,
  leaderboard_mode text not null default 'hidden',
  ranking_mode text not null default 'average',
  show_correctness text not null default 'after_end',
  pacing_mode text not null default 'self_paced',
  scoring_mode text not null default 'time_weighted',
  team_names jsonb not null default '{}'::jsonb
);

create table if not exists public.quiz_current_questions (
  run_id text primary key references public.quiz_runs(id) on delete cascade,
  round_id text not null,
  prompt text not null,
  options jsonb not null,
  question_index integer not null,
  points integer not null,
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  revision integer not null
);

create table if not exists public.quiz_public_boards (
  run_id text primary key references public.quiz_runs(id) on delete cascade,
  quiz_id text not null,
  title text not null,
  mode text not null default 'hidden',
  ranking_mode text not null default 'average',
  published_revision integer not null default 0,
  updated_at timestamptz not null default now(),
  individuals jsonb not null default '[]'::jsonb,
  teams jsonb not null default '[]'::jsonb
);

-- ---------------------------------------------------------------------------
-- 4. Deny-by-Default Row Level Security
-- ---------------------------------------------------------------------------

alter table public.quizzes enable row level security;
alter table public.quiz_draft_questions enable row level security;
alter table public.quiz_import_previews enable row level security;
alter table public.quiz_versions enable row level security;
alter table public.quiz_version_questions enable row level security;
alter table public.quiz_runs enable row level security;
alter table public.quiz_join_tokens enable row level security;
alter table public.quiz_run_students enable row level security;
alter table public.quiz_rounds enable row level security;
alter table public.quiz_answers enable row level security;
alter table public.quiz_control_requests enable row level security;
alter table public.quiz_audit_logs enable row level security;
alter table public.quiz_views enable row level security;
alter table public.quiz_current_questions enable row level security;
alter table public.quiz_public_boards enable row level security;

-- Projection read policies (writes are server service_role only)
drop policy if exists "Read sanitized quiz views" on public.quiz_views;
create policy "Read sanitized quiz views"
  on public.quiz_views
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Read open sanitized current question" on public.quiz_current_questions;
create policy "Read open sanitized current question"
  on public.quiz_current_questions
  for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.quiz_views v
      where v.run_id = quiz_current_questions.run_id
        and v.state = 'question_open'
    )
  );

drop policy if exists "Read public board when live or final" on public.quiz_public_boards;
create policy "Read public board when live or final"
  on public.quiz_public_boards
  for select
  to anon, authenticated
  using (mode in ('live', 'final'));

-- Realtime publication for live run state, active host-paced question, and public leaderboard
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'quiz_views'
  ) then
    alter publication supabase_realtime add table public.quiz_views;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'quiz_current_questions'
  ) then
    alter publication supabase_realtime add table public.quiz_current_questions;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'quiz_public_boards'
  ) then
    alter publication supabase_realtime add table public.quiz_public_boards;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Helper & Atomic RPC Functions (Security Definer, called by server only)
-- ---------------------------------------------------------------------------

create or replace function public.calc_question_score(
  p_max_points integer,
  p_is_correct boolean,
  p_elapsed_ms integer,
  p_max_duration_sec integer,
  p_scoring_mode text
)
returns table (
  awarded_points integer,
  base_points integer,
  time_bonus integer
)
language plpgsql
immutable
as $$
declare
  v_base integer;
  v_max_bonus integer;
  v_max_ms numeric;
  v_clamped_ms numeric;
  v_ratio numeric;
  v_bonus integer;
begin
  if not p_is_correct or p_max_points <= 0 then
    return query select 0, 0, 0;
    return;
  end if;

  if coalesce(p_scoring_mode, 'time_weighted') = 'fixed' then
    return query select p_max_points, p_max_points, 0;
    return;
  end if;

  v_base := round(p_max_points * 0.9)::integer;
  v_max_bonus := greatest(0, p_max_points - v_base);
  v_max_ms := greatest(1, coalesce(p_max_duration_sec, 30) * 1000)::numeric;
  v_clamped_ms := least(v_max_ms, greatest(0, coalesce(p_elapsed_ms, 0))::numeric);
  v_ratio := (v_max_ms - v_clamped_ms) / v_max_ms;
  v_bonus := round(v_max_bonus * v_ratio)::integer;

  return query select (v_base + v_bonus), v_base, v_bonus;
end;
$$;

create or replace function public.rpc_join_quiz_with_token(
  p_token_hash text,
  p_uid text,
  p_public_student_id text,
  p_display_name text,
  p_team_number integer,
  p_max_students integer default 500
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token public.quiz_join_tokens%rowtype;
  v_run public.quiz_runs%rowtype;
  v_student public.quiz_run_students%rowtype;
  v_count integer;
  v_pacing text;
  v_order jsonb := null;
  v_now timestamptz := clock_timestamp();
begin
  select * into v_token from public.quiz_join_tokens where token_hash = p_token_hash;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Invalid join link');
  end if;

  select * into v_run from public.quiz_runs where id = v_token.run_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Quiz run not found');
  end if;

  select * into v_student from public.quiz_run_students where run_id = v_run.id and uid = p_uid;
  if found then
    if v_student.status = 'removed' then
      return jsonb_build_object('ok', false, 'code', 'FORBIDDEN', 'message', 'You were removed from this quiz session');
    end if;
    return jsonb_build_object(
      'ok', true,
      'quizId', v_run.quiz_id,
      'runId', v_run.id,
      'publicStudentId', v_student.public_student_id
    );
  end if;

  if v_token.revoked_at is not null then
    return jsonb_build_object('ok', false, 'code', 'QUIZ_CLOSED', 'message', 'This join link has been revoked');
  end if;
  if v_token.expires_at < v_now then
    return jsonb_build_object('ok', false, 'code', 'QUIZ_CLOSED', 'message', 'This join link has expired');
  end if;
  if v_run.state <> 'lobby' or v_run.roster_locked then
    return jsonb_build_object('ok', false, 'code', 'QUIZ_CLOSED', 'message', 'Lobby is closed; joining is no longer permitted');
  end if;

  select count(*) into v_count from public.quiz_run_students where run_id = v_run.id;
  if v_count >= p_max_students then
    return jsonb_build_object('ok', false, 'code', 'CONFLICT', 'message', 'Quiz lobby has reached maximum student capacity');
  end if;

  v_pacing := coalesce(v_run.settings_snapshot->>'pacingMode', 'self_paced');
  if v_pacing = 'self_paced' then
    select coalesce(jsonb_agg(elem order by random()), '[]'::jsonb)
      into v_order
      from jsonb_array_elements_text(
        (select ordered_question_ids from public.quiz_versions where id = v_run.version_id)
      ) as elem;
  end if;

  insert into public.quiz_run_students (
    run_id, uid, quiz_id, public_student_id, display_name, team_number,
    status, acknowledged_rules, joined_at, question_order, current_step_index
  ) values (
    v_run.id, p_uid, v_run.quiz_id, p_public_student_id, p_display_name, p_team_number,
    'active', true, v_now, v_order, 0
  );

  return jsonb_build_object(
    'ok', true,
    'quizId', v_run.quiz_id,
    'runId', v_run.id,
    'publicStudentId', p_public_student_id
  );
end;
$$;

create or replace function public.rpc_get_or_advance_self_paced(
  p_quiz_id text,
  p_run_id text,
  p_uid text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_run public.quiz_runs%rowtype;
  v_student public.quiz_run_students%rowtype;
  v_q public.quiz_version_questions%rowtype;
  v_order jsonb;
  v_len integer;
  v_step integer;
  v_qid text;
  v_dur integer;
  v_pts integer;
  v_default_dur integer;
  v_default_pts integer;
  v_now timestamptz := clock_timestamp();
  v_opens timestamptz;
  v_closes timestamptz;
begin
  select * into v_run from public.quiz_runs where id = p_run_id and quiz_id = p_quiz_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Quiz run not found');
  end if;

  select * into v_student from public.quiz_run_students where run_id = p_run_id and uid = p_uid for update;
  if not found or v_student.status <> 'active' then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN', 'message', 'Not enrolled in this quiz session');
  end if;

  if v_run.state <> 'question_open' then
    return jsonb_build_object(
      'ok', true,
      'completed', (v_student.completed_at is not null),
      'currentStepIndex', v_student.current_step_index,
      'question', null
    );
  end if;

  v_default_dur := coalesce((v_run.settings_snapshot->>'defaultDurationSec')::integer, 30);
  v_default_pts := coalesce((v_run.settings_snapshot->>'defaultPoints')::integer, 100);
  v_order := v_student.question_order;

  if v_order is null or jsonb_typeof(v_order) <> 'array' or jsonb_array_length(v_order) = 0 then
    select coalesce(jsonb_agg(elem order by random()), '[]'::jsonb)
      into v_order
      from jsonb_array_elements_text(
        (select ordered_question_ids from public.quiz_versions where id = v_run.version_id)
      ) as elem;
    update public.quiz_run_students set question_order = v_order where run_id = p_run_id and uid = p_uid;
  end if;

  v_len := jsonb_array_length(v_order);
  v_step := v_student.current_step_index;

  if v_student.completed_at is not null or v_step >= v_len then
    return jsonb_build_object('ok', true, 'completed', true, 'currentStepIndex', v_len, 'question', null);
  end if;

  if v_student.current_step_opens_at is null or v_student.current_step_closes_at is null then
    v_qid := v_order->>v_step;
    select * into v_q from public.quiz_version_questions where version_id = v_run.version_id and id = v_qid;
    if not found then
      return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Question document missing');
    end if;
    v_dur := coalesce(v_q.duration_sec, v_default_dur);
    v_pts := coalesce(v_q.points, v_default_pts);
    v_opens := v_now;
    v_closes := v_now + make_interval(secs => v_dur);

    update public.quiz_run_students
      set current_step_opens_at = v_opens,
          current_step_closes_at = v_closes
      where run_id = p_run_id and uid = p_uid;
  elsif v_now >= v_student.current_step_closes_at then
    v_step := v_step + 1;
    if v_step >= v_len then
      update public.quiz_run_students
        set current_step_index = v_step,
            current_step_opens_at = null,
            current_step_closes_at = null,
            completed_at = v_now
        where run_id = p_run_id and uid = p_uid;
      return jsonb_build_object('ok', true, 'completed', true, 'currentStepIndex', v_step, 'question', null);
    end if;

    v_qid := v_order->>v_step;
    select * into v_q from public.quiz_version_questions where version_id = v_run.version_id and id = v_qid;
    if not found then
      return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Next question document missing');
    end if;
    v_dur := coalesce(v_q.duration_sec, v_default_dur);
    v_pts := coalesce(v_q.points, v_default_pts);
    v_opens := v_now;
    v_closes := v_now + make_interval(secs => v_dur);

    update public.quiz_run_students
      set current_step_index = v_step,
          current_step_opens_at = v_opens,
          current_step_closes_at = v_closes
      where run_id = p_run_id and uid = p_uid;
  else
    v_qid := v_order->>v_step;
    select * into v_q from public.quiz_version_questions where version_id = v_run.version_id and id = v_qid;
    if not found then
      return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Question document missing');
    end if;
    v_pts := coalesce(v_q.points, v_default_pts);
    v_opens := v_student.current_step_opens_at;
    v_closes := v_student.current_step_closes_at;
  end if;

  return jsonb_build_object(
    'ok', true,
    'completed', false,
    'currentStepIndex', v_step,
    'question', jsonb_build_object(
      'roundId', 'sp_' || v_qid,
      'prompt', v_q.prompt,
      'options', v_q.options,
      'index', v_step,
      'points', v_pts,
      'opensAtMs', (extract(epoch from v_opens) * 1000)::bigint,
      'closesAtMs', (extract(epoch from v_closes) * 1000)::bigint,
      'revision', v_run.revision
    )
  );
end;
$$;

create or replace function public.rpc_advance_expired_self_paced(
  p_quiz_id text,
  p_run_id text,
  p_uid text,
  p_round_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_run public.quiz_runs%rowtype;
  v_student public.quiz_run_students%rowtype;
  v_q public.quiz_version_questions%rowtype;
  v_len integer;
  v_step integer;
  v_qid text;
  v_dur integer;
  v_pts integer;
  v_default_dur integer;
  v_default_pts integer;
  v_now timestamptz := clock_timestamp();
  v_opens timestamptz;
  v_closes timestamptz;
begin
  select * into v_run from public.quiz_runs where id = p_run_id and quiz_id = p_quiz_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Quiz run not found');
  end if;

  if coalesce(v_run.settings_snapshot->>'pacingMode', 'self_paced') <> 'self_paced' then
    return jsonb_build_object('ok', false, 'code', 'CONFLICT', 'message', 'Auto-advance is only enabled for self-paced quizzes');
  end if;
  if v_run.state <> 'question_open' then
    return jsonb_build_object('ok', false, 'code', 'QUIZ_CLOSED', 'message', 'Quiz run is not currently active');
  end if;

  select * into v_student from public.quiz_run_students where run_id = p_run_id and uid = p_uid for update;
  if not found or v_student.status <> 'active' then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN', 'message', 'Not enrolled in this quiz session');
  end if;

  v_len := coalesce(jsonb_array_length(v_student.question_order), 0);
  v_step := v_student.current_step_index;
  if v_student.completed_at is not null or v_step >= v_len then
    return jsonb_build_object('ok', true, 'completed', true, 'currentStepIndex', v_len, 'question', null);
  end if;

  v_default_dur := coalesce((v_run.settings_snapshot->>'defaultDurationSec')::integer, 30);
  v_default_pts := coalesce((v_run.settings_snapshot->>'defaultPoints')::integer, 100);
  v_qid := v_student.question_order->>v_step;

  -- Idempotent return if already advanced past p_round_id
  if ('sp_' || v_qid) <> p_round_id then
    select * into v_q from public.quiz_version_questions where version_id = v_run.version_id and id = v_qid;
    return jsonb_build_object(
      'ok', true,
      'completed', false,
      'currentStepIndex', v_step,
      'question', jsonb_build_object(
        'roundId', 'sp_' || v_qid,
        'prompt', v_q.prompt,
        'options', v_q.options,
        'index', v_step,
        'points', coalesce(v_q.points, v_default_pts),
        'opensAtMs', (extract(epoch from coalesce(v_student.current_step_opens_at, v_now)) * 1000)::bigint,
        'closesAtMs', (extract(epoch from coalesce(v_student.current_step_closes_at, v_now)) * 1000)::bigint,
        'revision', v_run.revision
      )
    );
  end if;

  if v_student.current_step_closes_at is not null and v_now < v_student.current_step_closes_at then
    return jsonb_build_object('ok', false, 'code', 'CONFLICT', 'message', 'Question timer has not expired yet');
  end if;

  v_step := v_step + 1;
  if v_step >= v_len then
    update public.quiz_run_students
      set current_step_index = v_step,
          current_step_opens_at = null,
          current_step_closes_at = null,
          completed_at = v_now
      where run_id = p_run_id and uid = p_uid;
    return jsonb_build_object('ok', true, 'completed', true, 'currentStepIndex', v_step, 'question', null);
  end if;

  v_qid := v_student.question_order->>v_step;
  select * into v_q from public.quiz_version_questions where version_id = v_run.version_id and id = v_qid;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Next question document missing');
  end if;

  v_dur := coalesce(v_q.duration_sec, v_default_dur);
  v_pts := coalesce(v_q.points, v_default_pts);
  v_opens := v_now;
  v_closes := v_now + make_interval(secs => v_dur);

  update public.quiz_run_students
    set current_step_index = v_step,
        current_step_opens_at = v_opens,
        current_step_closes_at = v_closes
    where run_id = p_run_id and uid = p_uid;

  return jsonb_build_object(
    'ok', true,
    'completed', false,
    'currentStepIndex', v_step,
    'question', jsonb_build_object(
      'roundId', 'sp_' || v_qid,
      'prompt', v_q.prompt,
      'options', v_q.options,
      'index', v_step,
      'points', v_pts,
      'opensAtMs', (extract(epoch from v_opens) * 1000)::bigint,
      'closesAtMs', (extract(epoch from v_closes) * 1000)::bigint,
      'revision', v_run.revision
    )
  );
end;
$$;

create or replace function public.rpc_submit_quiz_answer(
  p_quiz_id text,
  p_run_id text,
  p_uid text,
  p_round_id text,
  p_selected_option_id text,
  p_request_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_run public.quiz_runs%rowtype;
  v_student public.quiz_run_students%rowtype;
  v_existing public.quiz_answers%rowtype;
  v_round public.quiz_rounds%rowtype;
  v_q public.quiz_version_questions%rowtype;
  v_next_q public.quiz_version_questions%rowtype;
  v_pacing text;
  v_scoring text;
  v_default_dur integer;
  v_default_pts integer;
  v_now timestamptz := clock_timestamp();
  v_opens timestamptz;
  v_closes timestamptz;
  v_qid text;
  v_next_qid text;
  v_step integer;
  v_len integer;
  v_elapsed_ms integer;
  v_is_correct boolean;
  v_awarded integer;
  v_base integer;
  v_bonus integer;
  v_canon_idx integer;
  v_next_opens timestamptz;
  v_next_closes timestamptz;
  v_next_question jsonb := null;
  v_completed boolean := false;
begin
  select * into v_run from public.quiz_runs where id = p_run_id and quiz_id = p_quiz_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Quiz run not found');
  end if;

  select * into v_student from public.quiz_run_students where run_id = p_run_id and uid = p_uid for update;
  if not found or v_student.status <> 'active' then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN', 'message', 'Not enrolled in this quiz run');
  end if;

  v_pacing := coalesce(v_run.settings_snapshot->>'pacingMode', 'self_paced');
  v_scoring := coalesce(v_run.settings_snapshot->>'scoringMode', 'time_weighted');
  v_default_dur := coalesce((v_run.settings_snapshot->>'defaultDurationSec')::integer, 30);
  v_default_pts := coalesce((v_run.settings_snapshot->>'defaultPoints')::integer, 100);

  -- Idempotent retry check
  select * into v_existing from public.quiz_answers
    where run_id = p_run_id and round_id = p_round_id and student_uid = p_uid;
  if found then
    if v_existing.selected_option_id = p_selected_option_id then
      if v_pacing = 'self_paced' then
        v_len := coalesce(jsonb_array_length(v_student.question_order), 0);
        if v_student.completed_at is not null or v_student.current_step_index >= v_len then
          v_completed := true;
        else
          v_next_qid := v_student.question_order->>v_student.current_step_index;
          select * into v_next_q from public.quiz_version_questions where version_id = v_run.version_id and id = v_next_qid;
          if found then
            v_next_question := jsonb_build_object(
              'roundId', 'sp_' || v_next_qid,
              'prompt', v_next_q.prompt,
              'options', v_next_q.options,
              'index', v_student.current_step_index,
              'points', coalesce(v_next_q.points, v_default_pts),
              'opensAtMs', (extract(epoch from coalesce(v_student.current_step_opens_at, v_now)) * 1000)::bigint,
              'closesAtMs', (extract(epoch from coalesce(v_student.current_step_closes_at, v_now)) * 1000)::bigint,
              'revision', v_run.revision
            );
          end if;
        end if;
      end if;

      return jsonb_build_object(
        'ok', true,
        'accepted', true,
        'receiptId', v_existing.request_id,
        'receivedAt', to_char(v_existing.received_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'selectedOptionId', v_existing.selected_option_id,
        'nextQuestion', v_next_question,
        'completed', v_completed
      );
    end if;
    return jsonb_build_object('ok', false, 'code', 'CONFLICT', 'message', 'Answer already submitted for this question and cannot be changed.');
  end if;

  if v_run.state <> 'question_open' then
    return jsonb_build_object('ok', false, 'code', 'QUIZ_CLOSED', 'message', 'Question is no longer open.');
  end if;

  if v_pacing = 'self_paced' then
    v_len := coalesce(jsonb_array_length(v_student.question_order), 0);
    v_step := v_student.current_step_index;
    if v_student.completed_at is not null or v_step >= v_len then
      return jsonb_build_object('ok', false, 'code', 'QUIZ_CLOSED', 'message', 'You have completed all questions.');
    end if;

    v_qid := v_student.question_order->>v_step;
    if ('sp_' || v_qid) <> p_round_id then
      return jsonb_build_object('ok', false, 'code', 'CONFLICT', 'message', 'Submitted answer does not match your active question.');
    end if;

    v_opens := v_student.current_step_opens_at;
    v_closes := v_student.current_step_closes_at;
    if v_opens is null or v_closes is null then
      return jsonb_build_object('ok', false, 'code', 'CONFLICT', 'message', 'Question timer has not started yet.');
    end if;
    if v_now < v_opens or v_now >= v_closes then
      return jsonb_build_object('ok', false, 'code', 'DEADLINE_PASSED', 'message', 'Time is up for this question.');
    end if;

    select * into v_q from public.quiz_version_questions where version_id = v_run.version_id and id = v_qid;
    if not found then
      return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Immutable question record missing');
    end if;

    v_elapsed_ms := greatest(0, floor(extract(epoch from (v_now - v_opens)) * 1000)::integer);
    v_is_correct := (p_selected_option_id = v_q.correct_option_id);

    select s.awarded_points, s.base_points, s.time_bonus
      into v_awarded, v_base, v_bonus
      from public.calc_question_score(
        coalesce(v_q.points, v_default_pts),
        v_is_correct,
        v_elapsed_ms,
        coalesce(v_q.duration_sec, v_default_dur),
        v_scoring
      ) s;

    select (ord - 1)::integer into v_canon_idx
      from jsonb_array_elements_text(
        (select ordered_question_ids from public.quiz_versions where id = v_run.version_id)
      ) with ordinality as t(val, ord)
      where val = v_qid
      limit 1;

    insert into public.quiz_rounds (
      run_id, id, quiz_id, question_id, round_index, opened_at, scheduled_closes_at, status
    ) values (
      p_run_id, p_round_id, p_quiz_id, v_qid, coalesce(v_canon_idx, v_step), v_opens, v_closes, 'open'
    ) on conflict (run_id, id) do nothing;

    insert into public.quiz_answers (
      run_id, round_id, student_uid, quiz_id, question_id, shuffled_step_index,
      selected_option_id, is_correct, awarded_points, base_points, time_bonus,
      response_time_ms, team_number, request_id, received_at
    ) values (
      p_run_id, p_round_id, p_uid, p_quiz_id, v_qid, v_step,
      p_selected_option_id, v_is_correct, v_awarded, v_base, v_bonus,
      v_elapsed_ms, v_student.team_number, p_request_id, v_now
    );

    v_step := v_step + 1;
    if v_step < v_len then
      v_next_qid := v_student.question_order->>v_step;
      select * into v_next_q from public.quiz_version_questions where version_id = v_run.version_id and id = v_next_qid;
      v_next_opens := v_now;
      v_next_closes := v_now + make_interval(secs => coalesce(v_next_q.duration_sec, v_default_dur));

      update public.quiz_run_students
        set total_points = total_points + v_awarded,
            correct_count = correct_count + (case when v_is_correct then 1 else 0 end),
            answered_count = answered_count + 1,
            stats_updated_at = v_now,
            current_step_index = v_step,
            current_step_opens_at = v_next_opens,
            current_step_closes_at = v_next_closes
        where run_id = p_run_id and uid = p_uid;

      v_next_question := jsonb_build_object(
        'roundId', 'sp_' || v_next_qid,
        'prompt', v_next_q.prompt,
        'options', v_next_q.options,
        'index', v_step,
        'points', coalesce(v_next_q.points, v_default_pts),
        'opensAtMs', (extract(epoch from v_next_opens) * 1000)::bigint,
        'closesAtMs', (extract(epoch from v_next_closes) * 1000)::bigint,
        'revision', v_run.revision
      );
    else
      v_completed := true;
      update public.quiz_run_students
        set total_points = total_points + v_awarded,
            correct_count = correct_count + (case when v_is_correct then 1 else 0 end),
            answered_count = answered_count + 1,
            stats_updated_at = v_now,
            current_step_index = v_step,
            current_step_opens_at = null,
            current_step_closes_at = null,
            completed_at = v_now
        where run_id = p_run_id and uid = p_uid;
    end if;

    return jsonb_build_object(
      'ok', true,
      'accepted', true,
      'receiptId', p_request_id,
      'receivedAt', to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'selectedOptionId', p_selected_option_id,
      'nextQuestion', v_next_question,
      'completed', v_completed
    );
  end if;

  -- Host-paced mode
  if v_run.active_round_id is distinct from p_round_id then
    return jsonb_build_object('ok', false, 'code', 'CONFLICT', 'message', 'Submitted round does not match the active question.');
  end if;

  select * into v_round from public.quiz_rounds where run_id = p_run_id and id = p_round_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Question round not found');
  end if;
  if v_round.status <> 'open' then
    return jsonb_build_object('ok', false, 'code', 'QUIZ_CLOSED', 'message', 'Question round has closed.');
  end if;

  v_opens := v_round.opened_at;
  v_closes := v_round.scheduled_closes_at;
  if v_now < v_opens or v_now >= v_closes then
    return jsonb_build_object('ok', false, 'code', 'DEADLINE_PASSED', 'message', 'Time is up for this question.');
  end if;

  select * into v_q from public.quiz_version_questions where version_id = v_run.version_id and id = v_round.question_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Immutable question record missing');
  end if;

  v_elapsed_ms := greatest(0, floor(extract(epoch from (v_now - v_opens)) * 1000)::integer);
  v_is_correct := (p_selected_option_id = v_q.correct_option_id);

  select s.awarded_points, s.base_points, s.time_bonus
    into v_awarded, v_base, v_bonus
    from public.calc_question_score(
      coalesce(v_q.points, v_default_pts),
      v_is_correct,
      v_elapsed_ms,
      coalesce(v_q.duration_sec, v_default_dur),
      v_scoring
    ) s;

  insert into public.quiz_answers (
    run_id, round_id, student_uid, quiz_id, question_id,
    selected_option_id, is_correct, awarded_points, base_points, time_bonus,
    response_time_ms, team_number, request_id, received_at
  ) values (
    p_run_id, p_round_id, p_uid, p_quiz_id, v_round.question_id,
    p_selected_option_id, v_is_correct, v_awarded, v_base, v_bonus,
    v_elapsed_ms, v_student.team_number, p_request_id, v_now
  );

  update public.quiz_run_students
    set total_points = total_points + v_awarded,
        correct_count = correct_count + (case when v_is_correct then 1 else 0 end),
        answered_count = answered_count + 1,
        stats_updated_at = v_now
    where run_id = p_run_id and uid = p_uid;

  return jsonb_build_object(
    'ok', true,
    'accepted', true,
    'receiptId', p_request_id,
    'receivedAt', to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'selectedOptionId', p_selected_option_id
  );
end;
$$;

create or replace function public.rpc_reconcile_student_stats(p_run_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.quiz_run_students s
  set
    total_points = coalesce(agg.total_pts, 0),
    correct_count = coalesce(agg.correct_cnt, 0),
    answered_count = coalesce(agg.answered_cnt, 0),
    stats_updated_at = clock_timestamp()
  from (
    select
      a.student_uid,
      sum(a.awarded_points)::integer as total_pts,
      sum(case when a.is_correct then 1 else 0 end)::integer as correct_cnt,
      count(*)::integer as answered_cnt
    from public.quiz_answers a
    where a.run_id = p_run_id
    group by a.student_uid
  ) agg
  where s.run_id = p_run_id
    and s.uid = agg.student_uid;
end;
$$;
