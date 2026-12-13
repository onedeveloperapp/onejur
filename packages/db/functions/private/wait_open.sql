-- A client's wait opened in a conversation that has none open (parity AT-052): OneJur's while OneJur holds the
-- conversation, the team's otherwise; OneJur's is dropped once past the 24 hours it may write (msg.wait_window).
create or replace function private.wait_open(p_conversation uuid, p_at timestamptz, p_message uuid, p_cause text,
                                             p_owner text default null) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_org uuid;
  v_owner text;
begin
  select c.org_id, coalesce(p_owner, case when c.holder = 'onejur' then 'onejur' else 'team' end)
  into v_org, v_owner
  from msg.conversations c where c.id = p_conversation;
  if not found then
    return;
  end if;
  insert into msg.waits (org_id, conversation_id, started_at, start_message_id, cause, owner, counted)
  values (v_org, p_conversation, p_at, p_message, p_cause, v_owner, coalesce(private.wait_counted(p_conversation), false))
  on conflict (conversation_id) where ended_at is null and dropped_at is null do nothing
  returning id into v_id;
  if v_id is not null and v_owner = 'onejur' then
    perform private.enqueue('msg.wait_window', v_id::text, v_org, '{}'::jsonb, p_at + interval '24 hours');
  end if;
end
$$;
