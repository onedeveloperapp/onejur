-- Keeps the court's code a lawyer typed for a batch of their court login (parity ID-060; the owner, 2026-11-20),
-- sealed to that batch for OneJur's browser, for two minutes (custody.code_expire then discards it). `p_owner` is the
-- person the server acts for, which must be the lawyer of the login. A code typed again for the same batch replaces the
-- first. Answers stored, replaced or the refusal's code.
create or replace function worker.batch_code_store(
  p_org uuid,
  p_connection uuid,
  p_owner uuid,
  p_batch uuid,
  p_key_version integer,
  p_ephemeral_key text,
  p_iv text,
  p_ciphertext text,
  p_tag text
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c core.connections;
  held custody.batch_codes;
begin
  select * into c from core.connections x where x.id = p_connection and x.org_id = p_org for update;
  if c.id is null or c.owner_id is distinct from p_owner or p_batch is null then
    return 'not_found';
  end if;
  if c.custody is distinct from 'court_login' then
    return 'not_court_login';
  end if;
  if c.status not in ('connected', 'error') then
    return c.status;
  end if;
  select * into held from custody.batch_codes b where b.batch_id = p_batch for update;
  if held.batch_id is not null and held.connection_id <> c.id then
    return 'not_found';
  end if;
  insert into custody.batch_codes (batch_id, org_id, connection_id, key_version, ephemeral_key, iv, ciphertext, auth_tag)
  values (p_batch, c.org_id, c.id, p_key_version, p_ephemeral_key, p_iv, p_ciphertext, p_tag)
  on conflict (batch_id) do update set
    key_version = excluded.key_version, ephemeral_key = excluded.ephemeral_key, iv = excluded.iv,
    ciphertext = excluded.ciphertext, auth_tag = excluded.auth_tag, created_at = now(),
    expires_at = now() + interval '2 minutes';
  perform private.enqueue('custody.code_expire', p_batch::text, c.org_id, '{}'::jsonb, now() + interval '2 minutes');
  perform private.record_audit('custody.code_given', c.org_id, 'connection', c.id::text,
    jsonb_build_object('batch', p_batch, 'replaced', held.batch_id is not null));
  return case when held.batch_id is not null then 'replaced' else 'stored' end;
end
$$;
