-- A lawyer asks OneJur to read a lawsuit's history in the DJEN by its number (parity TB-030): a lawsuit the firm did not
-- import (an imported one has it asked by OneJur, D31), or again after a reading that failed; the last months of the
-- setting, within a monthly ceiling per firm on what people ask.
create or replace function api.djen_history_ask(p_lawsuit uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  l lawsuits.lawsuits;
  v_cap int := coalesce(((select private.knobs()) ->> 'djen_history_month_cap')::int, 200);
begin
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit and x.org_id = firm for update;
  if not found or l.cnj is null then
    raise exception 'lawsuit_not_found' using errcode = 'P0002';
  end if;
  if l.history_state in ('asked', 'read') then
    raise exception 'history_already' using errcode = '22023';
  end if;
  if (select count(*) from lawsuits.lawsuits x where x.org_id = firm and x.history_asked_by is not null
      and x.history_asked_at >= date_trunc('month', now())) >= v_cap then
    raise exception 'history_cap' using errcode = '22023';
  end if;
  update lawsuits.lawsuits set history_state = 'asked', history_asked_by = auth.uid(), history_asked_at = now(),
    history_failure = null
  where id = l.id;
  perform private.enqueue('lawsuits.djen_history', l.id::text, firm);
  perform private.record_audit('lawsuits.history_asked', firm, 'lawsuit', l.id::text, '{}'::jsonb);
end
$$;
