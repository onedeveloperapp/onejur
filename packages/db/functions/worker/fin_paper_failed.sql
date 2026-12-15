-- A client's paper that could not be issued after its tries (FI-033, FI-063): failed with the code, waiting for who
-- enters in the books to ask it again (fin.recibo_espera, fin.prestacao_espera). Only while asked and not issued.
-- Answers failed, or gone.
create or replace function worker.fin_paper_failed(p_paper uuid, p_code text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  x fin.client_papers;
begin
  select * into x from fin.client_papers p where p.id = p_paper and p.status = 'owed' and p.requested_at is not null
  for update;
  if not found then
    return 'gone';
  end if;
  update fin.client_papers
  set status = 'failed', attempts = attempts + 1,
      error = case when coalesce(p_code, '') ~ '^[a-z][a-z0-9_]{1,59}$' then p_code else 'render_failed' end
  where id = x.id;
  perform private.finance_paper_attention(x.id);
  perform private.record_event('case', x.case_id::text, x.org_id, 'case.money_paper_failed',
    jsonb_build_object('paper', x.id, 'kind', x.kind));
  return 'failed';
end
$$;
