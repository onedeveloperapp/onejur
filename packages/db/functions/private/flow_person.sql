-- A person of the firm answered or took a conversation (parity AT-020): what waited for the team and OneJur's answer
-- that waited for "Enviar" are theirs now, and the lines of attention close.
create or replace function private.flow_person(p_conversation uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_org uuid;
begin
  update msg.conversation_flow
  set waits_team_since = null, waits_reason = null, draft = null, draft_at = null, draft_why = null, updated_at = now()
  where conversation_id = p_conversation
  returning org_id into v_org;
  if v_org is not null then
    perform private.attention_close('msg.waits_team', v_org, 'conversation', p_conversation::text);
    perform private.attention_close('msg.draft_waits', v_org, 'conversation', p_conversation::text);
  end if;
end
$$;
