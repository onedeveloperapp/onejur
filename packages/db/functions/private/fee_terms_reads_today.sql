-- How many readings of its fee contract a firm had today, a day of Brasília (parity FI-042): the runs of the task
-- financeiro.honorarios.leitura, which are the readings' cost.
create or replace function private.fee_terms_reads_today(p_org uuid) returns int
language sql stable security definer set search_path = ''
as $$
  select count(*)::int from ai.runs r
  where r.org_id = p_org and r.task = 'financeiro.honorarios.leitura'
    and r.started_at >= private.brasilia_start(private.brasilia_today())
$$;
