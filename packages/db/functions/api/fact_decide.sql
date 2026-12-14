-- A person confirms what OneJur read of a lawsuit's outcome, or corrects a fact saying why (parity TB-063): a fact is
-- never deleted. Confirming the last one of a publication closes what waited for it.
create or replace function api.fact_decide(p_fact uuid, p_how text, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  f lawsuits.facts;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into f from lawsuits.facts x where x.id = p_fact and x.org_id = firm for update;
  if not found then
    raise exception 'fact_not_found' using errcode = 'P0002';
  end if;
  if p_how = 'confirm' then
    update lawsuits.facts set status = 'kept', confirmed_by = auth.uid(), confirmed_at = now() where id = f.id;
  elsif p_how = 'correct' then
    if v_reason is null or char_length(v_reason) not between 4 and 500 then
      raise exception 'correct_reason' using errcode = '22023';
    end if;
    update lawsuits.facts set status = 'corrected', corrected_reason = v_reason, confirmed_by = auth.uid(),
      confirmed_at = now() where id = f.id;
  else
    raise exception 'fact_how' using errcode = '22023';
  end if;
  if f.publication_id is not null and not exists (select 1 from lawsuits.facts x where x.publication_id = f.publication_id
                                                  and x.status = 'to_confirm') then
    perform private.attention_close('lawsuits.outcome_fact', firm, 'publication', f.publication_id::text);
  end if;
  perform private.record_audit('lawsuits.fact_decided', firm, 'fact', f.id::text, jsonb_build_object('how', p_how));
  if p_how = 'confirm' then
    perform private.judgment_deadlines(f.id);
  end if;
  perform private.case_close_check(f.case_id);
  perform private.enqueue('lawsuits.amount_due', f.lawsuit_id::text, firm);
  perform private.enqueue('lawsuits.judgment_paths', f.lawsuit_id::text, firm);
  perform private.enqueue('cases.state', f.case_id::text, firm);
end
$$;
