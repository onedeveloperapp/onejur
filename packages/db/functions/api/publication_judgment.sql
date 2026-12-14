-- A person says whether a decision is the lawsuit's judgment (parity TB-028), and, if it is, what it gave: the sentence
-- becomes a fact of the lawsuit, said as theirs, with what a sentence brings (its deadlines, its ways, the case's end).
create or replace function api.publication_judgment(p_publication uuid, p_is boolean, p_result text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  p lawsuits.publications;
  v_fact uuid;
begin
  select * into p from lawsuits.publications x where x.id = p_publication and x.org_id = firm for update;
  if not found or p.lawsuit_id is null then
    raise exception 'publication_not_found' using errcode = 'P0002';
  end if;
  if p_is and (p_result is null or p_result not in ('procedente', 'parcial', 'improcedente')) then
    raise exception 'judgment_result' using errcode = '22023';
  end if;
  update lawsuits.publications set judgment = p_is, judgment_by = auth.uid(), judgment_at = now() where id = p.id;
  if p_is and not exists (select 1 from lawsuits.facts f where f.publication_id = p.id and f.kind = 'sentenca') then
    insert into lawsuits.facts (org_id, lawsuit_id, case_id, publication_id, kind, result, rule, status, by_platform,
      confirmed_by, confirmed_at)
    values (firm, p.lawsuit_id, p.case_id, p.id, 'sentenca', p_result, 'sentenca-v1', 'kept', false, auth.uid(), now())
    returning id into v_fact;
    perform private.judgment_deadlines(v_fact);
    perform private.enqueue('lawsuits.judgment_paths', p.lawsuit_id::text, firm);
    perform private.case_close_check(p.case_id);
  end if;
  perform private.attention_close('lawsuits.judgment_unclear', firm, 'publication', p.id::text);
  perform private.record_audit('lawsuits.judgment_said', firm, 'publication', p.id::text,
    jsonb_build_object('judgment', p_is, 'result', p_result));
  perform private.enqueue('cases.state', p.case_id::text, firm) where p.case_id is not null;
end
$$;
