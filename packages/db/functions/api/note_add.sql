-- A person of the firm writes a note in a conversation (parity AT-050, AT-056), at aal2: kept in the conversation,
-- read only by the team, never sent; each person of the firm it cites is told on the bell. Returns the note.
create or replace function api.note_add(p_conversation uuid, p_body text, p_mentions uuid[]) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  c msg.conversations;
  v_body text := btrim(coalesce(p_body, ''));
  v_mentions uuid[];
  v_id uuid;
  v_user uuid;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if char_length(v_body) not between 1 and 4000 then
    raise exception 'note_invalid' using errcode = '22023';
  end if;
  select * into c from msg.conversations x where x.id = p_conversation and x.org_id = firm;
  if not found then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;
  -- Only people of the firm are cited, each once, never the writer.
  select coalesce(array_agg(distinct m.user_id), '{}') into v_mentions
  from core.memberships m where m.org_id = firm and m.user_id = any (coalesce(p_mentions, '{}')) and m.user_id <> auth.uid();
  insert into msg.notes (org_id, conversation_id, author, body, mentions)
  values (firm, c.id, auth.uid(), v_body, v_mentions)
  returning id into v_id;
  foreach v_user in array v_mentions loop
    perform private.notify(v_user, firm, 'conversas', 'atendimento.bell_mention', 'note:' || v_id::text || ':' || v_user::text,
      jsonb_build_object('name', (select p.display_name from core.profiles p where p.id = auth.uid())),
      '/atendimento?c=' || c.id::text);
  end loop;
  return v_id;
end
$$;
