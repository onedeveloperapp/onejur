-- A sócio or an advogado goes on without the answers (parity CA-032): the account that still lacks something, past the
-- rounds of questions or while the client does not answer, is taken as it is; kept with who and when, the questions
-- still open are withdrawn and the line of attention closes. Returns when.
create or replace function api.account_go_on(p_case uuid) returns timestamptz
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c cases.cases := private.account_case_writer(p_case);
  o cases.account_order;
begin
  if private.firm_function() is null or private.firm_function() not in ('socio', 'advogado') then
    raise exception 'not_your_decision' using errcode = '42501';
  end if;
  select * into o from cases.account_order x where x.case_id = c.id for update;
  if not found or o.state <> 'ready' or cardinality(o.missing) = 0 then
    raise exception 'nothing_missing' using errcode = '22023';
  end if;
  if o.go_on_at is not null then
    return o.go_on_at;
  end if;
  update cases.account_order set go_on_at = now(), go_on_by = auth.uid(), updated_at = now() where case_id = c.id;
  delete from cases.answers n where n.case_id = c.id and n.answer is null;
  perform private.account_attention(c.id);
  perform private.record_audit('cases.account_go_on', c.org_id, 'case', c.id::text, '{}'::jsonb);
  perform private.record_event('case', c.id::text, c.org_id, 'case.account_go_on', '{}'::jsonb);
  perform private.enqueue('cases.state', c.id::text, c.org_id);
  return now();
end
$$;
