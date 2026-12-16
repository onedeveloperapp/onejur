-- A person of the firm answered or took a conversation (parity AT-020): OneJur's call to the team and its answer that
-- waited for "Enviar" are theirs now, and the draft's line closes; the team's wait keeps its own line until a person
-- answers it (private.waits_attention, AT-053). The Funil follows it (F12): a person with the conversation is "Com uma
-- pessoa", and whether the team wrote while a card was open is counted.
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
    perform private.attention_close('msg.draft_waits', v_org, 'conversation', p_conversation::text);
    -- The Funil sees a person of the team in the conversation (F12).
    perform private.funnel_due(p_conversation);
  end if;
end
$$;
