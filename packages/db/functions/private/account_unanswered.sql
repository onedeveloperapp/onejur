-- Whether the account of a case waits for a sócio or an advogado to go on without the answers (parity CA-032): its
-- order is the case's and still lacks something, no question of it is open, and nobody went on yet.
create or replace function private.account_unanswered(p_case uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from cases.account_order o
    where o.case_id = p_case and o.state = 'ready' and cardinality(o.missing) > 0 and o.go_on_at is null
      and not exists (select 1 from cases.answers n where n.case_id = o.case_id and n.answer is null))
$$;
