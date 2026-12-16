-- Something the funnel reads of a conversation changed (parity MK-003): a turn of OneJur, a message of the person, a
-- person of the firm who took it or wrote in it. The worker follows it into its card (mkt.funnel_follow), and the
-- instant stays on the conversation until it did, for the reconciler. Only a conversation with the subject of an area
-- read, or a card open, is followed. The Remarketing looks at its cards again (private.followup_due). Returns whether
-- the Funil follows it.
create or replace function private.funnel_due(p_conversation uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_org uuid;
begin
  -- The Remarketing first: a card it lost comes back on the person's message before the Funil reads the conversation.
  perform private.followup_due(p_conversation);
  update msg.conversation_flow w set funnel_due_at = now()
  where w.conversation_id = p_conversation
    and (w.subject_area_id is not null
         or exists (select 1 from mkt.funnel_cards f where f.conversation_id = p_conversation and f.outcome is null))
  returning w.org_id into v_org;
  if v_org is null then
    return false;
  end if;
  perform private.enqueue('mkt.funnel_follow', p_conversation::text, v_org, '{}'::jsonb, now() + interval '2 seconds');
  return true;
end
$$;
