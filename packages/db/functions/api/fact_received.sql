-- Who works on a lawsuit registers on the case's outcome card an alvará as received (FI-090, FI-055, FI-046): the day
-- and the value that came, on the court's fact (an alvará OneJur read, or one the person registers now for the lawsuit,
-- p_fact null), once; a fact is corrected with why and never deleted (api.fact_decide). In the same transaction the
-- books' work is enqueued: the release and its split (fin.release_received) and the alvará's success fee
-- (fin.success_fee), each keyed by the fact. A sócio, a lawyer or the controladoria, at aal2, never in a support visit.
-- Answers the fact.
create or replace function api.fact_received(p_lawsuit uuid, p_fact uuid, p_on date, p_cents bigint) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  l lawsuits.lawsuits;
  f lawsuits.facts;
begin
  if p_on is null or p_on > private.brasilia_today() or p_on < private.brasilia_today() - 3650 then
    raise exception 'received_on' using errcode = '22023';
  end if;
  if p_cents is null or p_cents <= 0 or p_cents >= 100000000000000 then
    raise exception 'received_cents' using errcode = '22023';
  end if;
  if p_fact is not null then
    select * into f from lawsuits.facts x where x.id = p_fact and x.org_id = firm for update;
    if not found then
      raise exception 'fact_not_found' using errcode = 'P0002';
    end if;
    if f.kind <> 'alvara' or f.status = 'corrected' then
      raise exception 'fact_not_alvara' using errcode = '22023';
    end if;
    if f.received_on is not null then
      raise exception 'fact_received' using errcode = '22023';
    end if;
    update lawsuits.facts set received_on = p_on, received_cents = p_cents, received_by = auth.uid(),
      received_at = now()
    where id = f.id
    returning * into f;
  else
    select * into l from lawsuits.lawsuits x where x.id = p_lawsuit and x.org_id = firm;
    if not found then
      raise exception 'lawsuit_not_found' using errcode = 'P0002';
    end if;
    insert into lawsuits.facts (org_id, lawsuit_id, case_id, kind, cents, release, rule, status, by_platform,
                                confirmed_by, confirmed_at, received_on, received_cents, received_by, received_at)
    values (firm, l.id, l.case_id, 'alvara', p_cents, 'alvara', 'pessoa', 'kept', false, auth.uid(), now(), p_on,
            p_cents, auth.uid(), now())
    returning * into f;
  end if;
  perform private.enqueue('fin.release_received', f.id::text, firm);
  perform private.enqueue('fin.success_fee', f.id::text, firm);
  perform private.record_audit('lawsuits.fact_received', firm, 'fact', f.id::text,
    jsonb_build_object('cents', p_cents, 'new', p_fact is null));
  perform private.record_event('case', f.case_id::text, firm, 'case.alvara_received',
    jsonb_build_object('fact', f.id, 'cents', p_cents));
  perform private.enqueue('cases.state', f.case_id::text, firm);
  return f.id;
end
$$;
