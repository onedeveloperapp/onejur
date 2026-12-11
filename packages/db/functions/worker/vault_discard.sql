-- A sealed token nothing can open any more (custody.rekey; parity ID-058): the key that sealed it left VAULT_KEYS
-- (key_lost) or the seal does not open with it (seal_broken). The token is discarded and the account shows the error,
-- so the firm connects it again: a lost key takes the tokens it sealed with it. Answers discarded, or nothing.
create or replace function worker.vault_discard(p_org uuid, p_connection uuid, p_code text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c core.connections;
begin
  if p_code is null or p_code not in ('key_lost', 'seal_broken') then
    raise exception 'error_code_invalid' using errcode = '22023';
  end if;
  select * into c from core.connections x where x.id = p_connection and x.org_id = p_org for update;
  if c.id is null or c.custody is not null
     or not exists (select 1 from custody.secrets s where s.connection_id = c.id and s.scheme = 'vault') then
    return 'nothing';
  end if;
  delete from custody.secrets s where s.connection_id = c.id;
  if c.status in ('connected', 'error') then
    update core.connections x set status = 'error', last_error = p_code where x.id = c.id;
  end if;
  perform private.record_audit('core.vault_discarded', c.org_id, 'connection', c.id::text,
    jsonb_build_object('provider', c.provider, 'error_code', p_code));
  return 'discarded';
end
$$;
