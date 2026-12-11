-- The connections whose token an older key sealed (custody.rekey; parity ID-058): a batch of them, oldest key first.
-- Only what VAULT_KEYS sealed for a vendor's account: a lawyer's custody is never resealed (a key taken away ends it).
create or replace function worker.vault_rewrap_pending(p_key_version integer, p_limit integer)
returns table (org_id uuid, connection_id uuid)
language sql stable security definer set search_path = ''
as $$
  select s.org_id, s.connection_id
  from custody.secrets s
  join core.connections c on c.id = s.connection_id
  where s.scheme = 'vault' and s.key_version < p_key_version and c.custody is null
    and c.status in ('connected', 'error')
  order by s.key_version, s.created_at
  limit greatest(1, least(coalesce(p_limit, 100), 500))
$$;
