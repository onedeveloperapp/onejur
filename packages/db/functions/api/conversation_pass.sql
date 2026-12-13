-- A person of the firm passes a conversation to a colleague, with a note if they want (parity AT-020), at aal2: the
-- colleague holds it now (OneJur does not answer in it), what OneJur waited for settles as when a person takes it, the
-- note stays in the conversation citing the colleague, the thread says it, and the colleague is told on the bell.
-- Refuses passing to themself or to anyone not of the firm. Returns the colleague's name.
create or replace function api.conversation_pass(p_conversation uuid, p_to uuid, p_note text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  c msg.conversations;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_name text;
  v_event bigint;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if p_to is null or p_to = auth.uid()
     or not exists (select 1 from core.memberships m where m.org_id = firm and m.user_id = p_to) then
    raise exception 'pass_person' using errcode = '22023';
  end if;
  if v_note is not null and char_length(v_note) > 1000 then
    raise exception 'note_invalid' using errcode = '22023';
  end if;
  select * into c from msg.conversations x where x.id = p_conversation and x.org_id = firm for update;
  if not found then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;
  select coalesce(nullif(p.display_name, ''), '') into v_name from core.profiles p where p.id = p_to;
  update msg.conversations set holder = 'person', held_by = p_to, updated_at = now() where id = c.id;
  perform private.flow_person(c.id);
  if v_note is not null then
    insert into msg.notes (org_id, conversation_id, author, body, mentions) values (firm, c.id, auth.uid(), v_note, array[p_to]);
  end if;
  v_event := private.record_event('conversation', c.id::text, firm, 'conversation.passed',
    jsonb_build_object('to', v_name));
  perform private.record_audit('msg.conversation_passed', firm, 'conversation', c.id::text,
    jsonb_build_object('to', p_to, 'note', v_note is not null));
  perform private.notify(p_to, firm, 'conversas', 'atendimento.bell_passed', 'pass:' || v_event::text,
    jsonb_build_object('name', (select p.display_name from core.profiles p where p.id = auth.uid())),
    '/atendimento?c=' || c.id::text);
  return v_name;
end
$$;
