-- A person of the firm asks a paper to be issued again (parity CA-047): one that waited for a fact (after giving it)
-- or whose issue failed. With the second factor, never in a support visit. Returns issuing.
create or replace function api.paper_retry(p_paper uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  x docs.case_papers;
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
  select * into x from docs.case_papers p where p.id = p_paper and p.org_id = v_firm for update;
  if not found then
    raise exception 'paper_not_found' using errcode = 'P0002';
  end if;
  if x.state = 'issuing' then
    return 'issuing';
  end if;
  if x.state not in ('incomplete', 'failed') then
    raise exception 'paper_settled' using errcode = '22023';
  end if;
  update docs.case_papers set state = 'issuing', missing = null, problem = null, state_since = now() where id = x.id;
  perform private.record_audit('docs.paper_retried', x.org_id, 'case_paper', x.id::text,
    jsonb_build_object('was', x.state));
  perform private.enqueue('docs.papers_issue', x.id::text, x.org_id);
  perform private.enqueue('cases.state', x.case_id::text, x.org_id);
  return 'issuing';
end
$$;
