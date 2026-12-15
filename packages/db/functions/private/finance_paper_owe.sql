-- A paper a client is owed (FI-033, FI-063), just written: where the firm lets OneJur issue it (the autonomy decision
-- client_receipt, OneJur's by default) it is asked at once and issued by the worker on the render lane
-- (fin.issue_client_paper, keyed by the paper), in the transaction of the payment or the transfer that owes it; where
-- the firm keeps it for a person, it waits for "Emitir" and what waits says so (fin.recibo_espera,
-- fin.prestacao_espera).
create or replace function private.finance_paper_owe(p_paper uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  x fin.client_papers;
begin
  select * into x from fin.client_papers where id = p_paper and status = 'owed' for update;
  if not found then
    return;
  end if;
  if (private.autonomy_mode(x.org_id, 'client_receipt')).mode is distinct from 'approval' then
    update fin.client_papers set requested_at = now() where id = x.id and requested_at is null;
    perform private.enqueue('fin.issue_client_paper', x.id::text, x.org_id);
  end if;
  perform private.finance_paper_attention(x.id);
end
$$;
