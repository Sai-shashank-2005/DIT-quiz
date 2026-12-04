-- Reduce lock contention on quiz_run_signals and optimize answer submission

-- 1. Only fire roster/student signal on actual roster/completion changes,
--    not on every step timer tick or points update (answers already fire trg_quiz_answers_signal).
drop trigger if exists trg_quiz_run_students_signal on public.quiz_run_students;
create trigger trg_quiz_run_students_signal
  after insert or delete or update of status, team_number, display_name, completed_at
  on public.quiz_run_students
  for each row execute function public.trg_sync_run_signal();

-- 2. Helpful index for join token lookups by run
create index if not exists idx_quiz_join_tokens_run
  on public.quiz_join_tokens (run_id);

-- 3. Avoid redundant quiz_rounds insert/scan on every self-paced answer when the round already exists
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

    if not exists (
      select 1 from public.quiz_rounds where run_id = p_run_id and id = p_round_id
    ) then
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
    end if;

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
