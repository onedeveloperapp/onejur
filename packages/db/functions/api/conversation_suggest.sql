-- A person of the firm asks OneJur to suggest the next message of a conversation (parity AT-037): the job msg.suggest
-- on the interactive lane writes it, and the field reads the row until it comes. Their earlier suggestion of the same
-- conversation goes. At most suggestions_per_hour an hour per firm. Never in a support visit. On the record without the
-- text. Returns the suggestion.
create or replace function api.conversation_suggest(p_conversation uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_per_hour int := coalesce(((select private.knobs()) ->> 'suggestions_per_hour')::int, 300);
  v_id uuid;
begin
  if auth.uid() is null or v_firm is null then
    raise exception 'no_session' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  if not exists (select 1 from msg.conversations c where c.id = p_conversation and c.org_id = v_firm) then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;
  if (select count(*) from msg.suggestions s where s.org_id = v_firm and s.asked_at > now() - interval '1 hour')
     >= v_per_hour then
    raise exception 'suggest_limit' using errcode = '54000';
  end if;
  delete from msg.suggestions s where s.user_id = auth.uid() and s.conversation_id = p_conversation;
  insert into msg.suggestions (org_id, conversation_id, user_id)
  values (v_firm, p_conversation, auth.uid())
  returning id into v_id;
  perform private.enqueue('msg.suggest', v_id::text, v_firm, '{}'::jsonb, now());
  perform private.record_audit('msg.suggestion_asked', v_firm, 'conversation', p_conversation::text, '{}'::jsonb);
  return v_id;
end
$$;
