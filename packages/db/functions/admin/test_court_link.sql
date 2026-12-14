-- The operator makes the link of a test firm's test court (parity TB-105, TB-106; D44): only for a firm marked as a test
-- firm, at aal2; a new link ends the one before. Returns the token, this once.
create or replace function admin.test_court_link(p_firm uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_token text := translate(rtrim(encode(extensions.gen_random_bytes(24), 'base64'), '='), '+/', '-_');
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if not exists (select 1 from core.firm_entitlements e where e.org_id = p_firm and e.test_since is not null) then
    raise exception 'not_test_firm' using errcode = '22023';
  end if;
  update core.access_links set revoked_at = now()
  where org_id = p_firm and purpose = 'test_court' and revoked_at is null;
  insert into core.access_links (org_id, purpose, token_hash, subject_type, subject_id, created_by)
  values (p_firm, 'test_court', sha256(convert_to(v_token, 'UTF8')), 'firm', p_firm::text, auth.uid());
  perform private.record_audit('admin.test_court_link', p_firm, 'firm', p_firm::text, '{}'::jsonb);
  return v_token;
end
$$;
