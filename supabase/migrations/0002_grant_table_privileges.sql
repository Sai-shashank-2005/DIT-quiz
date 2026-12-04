-- Grant table, sequence, and server-only RPC privileges for Supabase roles

grant usage on schema public to anon, authenticated, service_role;

-- Server (service_role) gets full access to all tables and sequences
grant all privileges on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Browser clients (anon / authenticated) can only read the 3 sanitized projection tables (guarded by RLS)
grant select on public.quiz_views to anon, authenticated;
grant select on public.quiz_current_questions to anon, authenticated;
grant select on public.quiz_public_boards to anon, authenticated;

-- Restrict Security Definer RPCs so only the server (service_role) can invoke them
revoke all on function public.rpc_join_quiz_with_token(text, text, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.rpc_join_quiz_with_token(text, text, text, text, integer, integer) to service_role;

revoke all on function public.rpc_get_or_advance_self_paced(text, text, text) from public, anon, authenticated;
grant execute on function public.rpc_get_or_advance_self_paced(text, text, text) to service_role;

revoke all on function public.rpc_advance_expired_self_paced(text, text, text, text) from public, anon, authenticated;
grant execute on function public.rpc_advance_expired_self_paced(text, text, text, text) to service_role;

revoke all on function public.rpc_submit_quiz_answer(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.rpc_submit_quiz_answer(text, text, text, text, text, text) to service_role;

revoke all on function public.rpc_reconcile_student_stats(text) from public, anon, authenticated;
grant execute on function public.rpc_reconcile_student_stats(text) to service_role;
