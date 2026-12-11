-- A person of the firm accepts or refuses a document of a case (parity CA-040): one OneJur's check left for them, one
-- OneJur decided (a person may change it) or one whose check failed. Refusing asks for the reason the client reads.
-- With the second factor, never in a support visit. Where the check waits as an approval, the approval is decided too,
-- as the person decided (counted as a correction when it differs from OneJur's suggestion). Returns the new state.
drop function if exists api.case_document_decide(uuid, boolean, text);
create or replace function api.case_document_decide(p_doc uuid, p_accept boolean, p_reason text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  d docs.case_documents;
  r ai.runs;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if auth.uid() is null then
    raise exception 'no_session' using errcode = '42501';
  end if;
  if v_firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  if p_accept is null then
    raise exception 'invalid' using errcode = '22023';
  end if;
  select * into d from docs.case_documents x where x.id = p_doc and x.org_id = v_firm for update;
  if not found then
    raise exception 'document_not_found' using errcode = 'P0002';
  end if;
  if d.state in ('sending', 'checking') then
    raise exception 'document_busy' using errcode = '22023';
  end if;
  if not p_accept and (v_reason is null or char_length(v_reason) not between 3 and 400) then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if d.approval_id is not null
     and exists (select 1 from ai.approvals a where a.id = d.approval_id and a.status = 'pending') then
    select * into r from ai.runs x where x.id = d.run_id;
    perform api.decide_approval(d.approval_id, 'approved',
      coalesce(r.output, '{}'::jsonb) || jsonb_build_object(
        'decisao', case when p_accept then 'aceitar' else 'recusar' end,
        'motivo', case when p_accept then '' else v_reason end));
  end if;
  return private.case_document_apply(d.id, p_accept, v_reason, 'person');
end
$$;
