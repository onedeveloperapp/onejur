-- Who enters in the books asks a client's paper to be issued (FI-033, FI-063): "Emitir" a receipt or a statement of
-- account the firm keeps for a person (client_receipt), or one that failed after its tries. OneJur issues it on the
-- render lane (fin.issue_client_paper). With the second factor.
create or replace function api.fin_paper_issue(p_paper uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  x fin.client_papers;
begin
  select * into x from fin.client_papers p where p.id = p_paper and p.org_id = firm for update;
  if not found then
    raise exception 'paper_not_found' using errcode = 'P0002';
  end if;
  if x.status not in ('owed', 'failed') then
    raise exception 'paper_not_owed' using errcode = '22023';
  end if;
  update fin.client_papers set status = 'owed', requested_by = auth.uid(), requested_at = now(), error = null
  where id = x.id;
  perform private.enqueue('fin.issue_client_paper', x.id::text, firm);
  perform private.finance_paper_attention(x.id);
  perform private.record_audit('fin.paper_asked', firm, 'client_paper', x.id::text, jsonb_build_object('kind', x.kind));
end
$$;
