-- A document of a case accepted or refused (parity CA-040): by OneJur alone, where the firm lets it decide, or by a
-- person. Refused, it keeps the reason the client reads; accepted, what it says of its person fills what the record
-- lacks. The need follows, the case's timeline and the trail say who decided, and the case's state is computed again.
drop function if exists private.case_document_apply(uuid, boolean, text, text);
create or replace function private.case_document_apply(
  p_doc uuid, p_accept boolean, p_reason text, p_how text, p_by uuid default null
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  d docs.case_documents;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_person uuid;
  v_filled text[] := '{}';
begin
  select * into d from docs.case_documents x where x.id = p_doc for update;
  if not found then
    raise exception 'document_not_found' using errcode = 'P0002';
  end if;
  if not p_accept and (v_reason is null or char_length(v_reason) not between 3 and 400) then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  update docs.case_documents set
    state = case when p_accept then 'accepted' else 'refused' end,
    reason = case when p_accept then null else v_reason end,
    failed_code = null,
    decided_how = p_how,
    decided_by = case when p_how = 'person' then coalesce(p_by, auth.uid()) end,
    decided_at = now()
  where id = d.id;
  if p_accept and d.party_id is not null then
    select x.person_id into v_person from cases.parties x where x.id = d.party_id;
    v_filled := private.person_fill(v_person, d.read, d.id, d.kind);
  end if;
  perform private.need_sync(d.need_id);
  -- OneJur's work (TR-049): the check it decided alone, and the record it filled from the document.
  if p_how = 'onejur' then
    perform private.record_work('docs.document_checked', d.org_id, d.case_id, 'case_document', d.id::text);
  end if;
  if cardinality(v_filled) > 0 then
    perform private.record_work('docs.data_read', d.org_id, d.case_id, 'case_document', d.id::text);
  end if;
  if p_how = 'onejur' then
    perform set_config('app.actor', 'ai', true);
  end if;
  perform private.record_audit('docs.case_document_decided', d.org_id, 'case_document', d.id::text,
    jsonb_build_object('accepted', p_accept, 'how', p_how, 'filled', to_jsonb(v_filled)));
  perform private.record_event('case', d.case_id::text, d.org_id,
    case when p_accept then 'case.document_accepted' else 'case.document_refused' end,
    jsonb_build_object('document', d.id, 'kind', d.kind, 'how', p_how));
  perform private.enqueue('cases.state', d.case_id::text, d.org_id);
  return case when p_accept then 'accepted' else 'refused' end;
end
$$;
