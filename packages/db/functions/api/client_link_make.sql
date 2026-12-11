-- A person of the firm makes the client's link of a case (parity CA-063, CA-064): for its first claimant, valid for
-- client_link_days, the claimant's live link ended as renewed. The token comes back this once, to copy or to open on the
-- firm's WhatsApp; only its hash is kept. On the case's timeline and on the record, never the token. Never in a support
-- visit, nor of a case that ended.
drop function if exists api.client_link_make(uuid);
create or replace function api.client_link_make(p_case uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_stage text;
  v_party uuid;
  v_id uuid := gen_random_uuid();
  v_days int := least(greatest(coalesce(((select private.knobs()) ->> 'client_link_days')::int, 30), 1), 90);
  v_expires timestamptz := now() + make_interval(days => v_days);
  v_token text;
  v_access uuid;
begin
  if auth.uid() is null or v_firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  select c.stage into v_stage from cases.cases c where c.id = p_case and c.org_id = v_firm for update;
  if not found then
    raise exception 'case_not_found' using errcode = 'P0002';
  end if;
  if v_stage in ('closed', 'refused') then
    raise exception 'case_ended' using errcode = '22023';
  end if;
  select x.id into v_party from cases.parties x
  where x.case_id = p_case and x.role = 'author' order by x.position, x.added_at limit 1;
  if v_party is null then
    raise exception 'author_missing' using errcode = '22023';
  end if;

  perform private.client_link_end(p_case, v_party, 'renewed', auth.uid());
  v_token := private.access_link_create('client', v_firm, 'client_link', v_id::text, v_expires);
  select l.id into v_access from core.access_links l where l.token_hash = sha256(convert_to(v_token, 'UTF8'));
  insert into cases.client_link_state (id, org_id, case_id, party_id, access_link_id, made_by, expires_at)
  values (v_id, v_firm, p_case, v_party, v_access, auth.uid(), v_expires);

  perform private.record_event('case', p_case::text, v_firm, 'case.link_made', jsonb_build_object('link', v_id));
  perform private.record_audit('cases.client_link_made', v_firm, 'case', p_case::text, jsonb_build_object('link', v_id));
  perform private.enqueue('cases.state', p_case::text, v_firm);
  return jsonb_build_object('link', v_id, 'token', v_token, 'expires_at', v_expires);
end
$$;
