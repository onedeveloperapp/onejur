-- The predicate of work.candidatos_parados (the hourly check of attention; parity TR-025, TR-073): every open vacancy's
-- candidates nobody moved for days, for each person who sees the vacancy (private.candidates_waiting).
create or replace function private.attention_candidates_waiting() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select * from private.candidates_waiting(null)
$$;
