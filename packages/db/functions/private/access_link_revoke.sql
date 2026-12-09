-- Ends a link at once. A person revokes only their own firm's links.
create or replace function private.access_link_revoke(p_id uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update core.access_links set revoked_at = now()
  where id = p_id and revoked_at is null and (auth.uid() is null or org_id = private.firm());
  return found;
end
$$;
