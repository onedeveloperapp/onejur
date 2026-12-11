-- What came of OneJur's check of a document of a case, in the transaction that ends its job (parity CA-040):
--   decided  the firm lets OneJur decide: the suggestion is the decision (private.case_document_apply);
--   held     a person decides: the document waits with the suggestion and the approval that holds it;
--   failed   the check could not be done: the document waits for a person, with the code.
-- What the check read is kept beside the document in every case. A document no longer being checked is left as it is.
drop function if exists worker.case_document_checked(uuid, text, uuid, uuid, text, jsonb);
create or replace function worker.case_document_checked(
  p_doc uuid,
  p_outcome text,
  p_run uuid,
  p_approval uuid,
  p_code text,
  p_answer jsonb
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  d docs.case_documents;
  a jsonb := coalesce(p_answer, '{}'::jsonb);
begin
  if p_outcome is null or p_outcome not in ('decided', 'held', 'failed') then
    raise exception 'outcome_invalid' using errcode = '22023';
  end if;
  select * into d from docs.case_documents x where x.id = p_doc for update;
  if not found or d.state <> 'checking' then
    return coalesce(d.state, 'gone');
  end if;
  if p_outcome <> 'failed' and (a ->> 'suggestion') not in ('accept', 'refuse') then
    raise exception 'answer_invalid' using errcode = '22023';
  end if;
  update docs.case_documents set
    run_id = coalesce(p_run, run_id),
    approval_id = p_approval,
    suggestion = a ->> 'suggestion',
    hold = case when p_outcome = 'held' and a ->> 'hold' in ('identity_other_name', 'address_other_name', 'address_day_unread')
                then a ->> 'hold' end,
    identified = nullif(left(btrim(coalesce(a ->> 'identified', '')), 80), ''),
    note = nullif(left(btrim(coalesce(a ->> 'note', '')), 300), ''),
    name_on_document = nullif(left(btrim(coalesce(a ->> 'name_on_document', '')), 160), ''),
    name_matches = case when a ->> 'name_matches' in ('sim', 'nao', 'sem_nome') then a ->> 'name_matches' end,
    read = case when jsonb_typeof(a -> 'read') = 'object' then a -> 'read' else '{}'::jsonb end,
    reason = case when a ->> 'suggestion' = 'refuse' then nullif(left(btrim(coalesce(a ->> 'reason', '')), 400), '') end,
    state = case p_outcome when 'held' then 'to_decide' when 'failed' then 'failed' else state end,
    failed_code = case when p_outcome = 'failed' then coalesce(nullif(p_code, ''), 'check_failed') end
  where id = d.id;
  if p_outcome = 'decided' then
    return private.case_document_apply(d.id, a ->> 'suggestion' = 'accept', a ->> 'reason', 'onejur');
  end if;
  perform private.need_sync(d.need_id);
  perform private.enqueue('cases.state', d.case_id::text, d.org_id);
  return case p_outcome when 'held' then 'to_decide' else 'failed' end;
end
$$;
