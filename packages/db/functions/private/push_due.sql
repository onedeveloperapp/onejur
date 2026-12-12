-- A browser's notice owed to a person (parity AT-054), enqueued only when the person has a device for it: a line of
-- their bell (n:<notification>), or a client's message in a conversation they hold (m:<message>).
create or replace function private.push_due(p_user uuid, p_org uuid, p_key text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_user is not null and exists (select 1 from core.push_devices d where d.user_id = p_user) then
    perform private.enqueue('msg.push', p_key, p_org, '{}'::jsonb, now());
  end if;
end
$$;
