-- Something the Remarketing reads of a card changed (parity MK-015, MK-018): a message in its conversation, a person who
-- moved it, lost it or undid a move, a stage's rule saved. The card is marked due and looked at again in a moment
-- (mkt.followup_settle), and the hourly net finds it if that job was lost. Returns whether the card exists.
create or replace function private.followup_card_due(p_card uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_org uuid;
begin
  update mkt.funnel_cards f set followup_due_at = now()
  where f.id = p_card and f.conversation_id is not null
  returning f.org_id into v_org;
  if v_org is null then
    return false;
  end if;
  perform private.enqueue('mkt.followup_settle', p_card::text, v_org, '{}'::jsonb, now() + interval '2 seconds');
  return true;
end
$$;
