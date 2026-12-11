-- Opens a lawyer's custody for a use declared in the same call (parity ID-059, ID-060), kept in core.custody_uses with
-- the seal it opened, and in the trail. A cloud signature opens to test it (authorization.check: one text, once per
-- seal, within 15 minutes of it) or to sign the files of a package (filing.package: the package and the SHA-256 of
-- each file, at most 200); a court login opens to test it (login.check) or for a batch the lawyer approved
-- (filing.batch). A custody whose lawyer is no longer a lawyer of the firm ends here. Answers the envelope with the
-- use's id, or {ok: false, code}.
create or replace function worker.custody_open(
  p_org uuid,
  p_connection uuid,
  p_purpose text,
  p_subject uuid default null,
  p_case uuid default null,
  p_documents text[] default null
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c core.connections;
  s custody.secrets;
  docs text[] := coalesce(p_documents, '{}'::text[]);
  made uuid;
begin
  select * into c from core.connections x where x.id = p_connection and x.org_id = p_org for update;
  if c.id is null then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;
  if c.custody is null then
    return jsonb_build_object('ok', false, 'code', 'not_custody');
  end if;
  if p_purpose is null or not (
       (c.custody = 'cloud_signature' and p_purpose in ('authorization.check', 'filing.package'))
       or (c.custody = 'court_login' and p_purpose in ('login.check', 'filing.batch'))) then
    return jsonb_build_object('ok', false, 'code', 'invalid_purpose');
  end if;
  if c.custody = 'cloud_signature' and (
       cardinality(docs) not between 1 and 200
       or array_to_string(docs, ',') !~ '^[0-9a-f]{64}(,[0-9a-f]{64})*$') then
    return jsonb_build_object('ok', false, 'code', 'invalid_documents');
  end if;
  if (c.custody = 'court_login' and cardinality(docs) > 0)
     or (p_purpose = 'authorization.check' and (cardinality(docs) <> 1 or p_subject is not null))
     or (p_purpose in ('filing.package', 'filing.batch') and p_subject is null) then
    return jsonb_build_object('ok', false, 'code', 'invalid_use');
  end if;
  if private.connection_expire(c.id) = 'expired' then
    return jsonb_build_object('ok', false, 'code', 'expired');
  end if;
  if c.status not in ('connected', 'error') then
    return jsonb_build_object('ok', false, 'code', c.status);
  end if;
  if not exists (select 1 from core.memberships m where m.user_id = c.owner_id and m.org_id = c.org_id
                 and m.firm_function in ('socio', 'advogado')) then
    perform private.custody_end(c.id, 'owner_gone', null);
    return jsonb_build_object('ok', false, 'code', 'owner_gone');
  end if;
  select * into s from custody.secrets x where x.connection_id = c.id;
  if s.connection_id is null then
    return jsonb_build_object('ok', false, 'code', 'no_secret');
  end if;
  if p_purpose = 'authorization.check' then
    if exists (select 1 from core.custody_uses u where u.seal_id = s.seal_id and u.purpose = 'authorization.check') then
      return jsonb_build_object('ok', false, 'code', 'check_used');
    end if;
    if s.created_at < now() - interval '15 minutes' then
      return jsonb_build_object('ok', false, 'code', 'check_late');
    end if;
  end if;
  insert into core.custody_uses (org_id, connection_id, owner_id, custody, provider, purpose, subject_id, case_id,
    seal_id, document_hashes)
  values (c.org_id, c.id, c.owner_id, c.custody, c.provider, p_purpose, p_subject, p_case, s.seal_id, docs)
  returning id into made;
  update core.connections x set last_used_at = now() where x.id = c.id;
  perform private.record_audit('custody.opened', c.org_id, 'connection', c.id::text,
    jsonb_strip_nulls(jsonb_build_object('custody', c.custody, 'provider', c.provider, 'purpose', p_purpose,
      'use', made, 'subject', p_subject, 'case', p_case, 'documents', nullif(cardinality(docs), 0))));
  return jsonb_build_object(
    'ok', true,
    'use_id', made,
    'scheme', s.scheme,
    'envelope', jsonb_strip_nulls(jsonb_build_object('key_version', s.key_version, 'iv', s.iv,
      'ciphertext', s.ciphertext, 'tag', s.auth_tag, 'ephemeral_key', s.ephemeral_key))
  );
end
$$;
