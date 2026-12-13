-- One step of the check of a client's data, applied in one transaction (msg.data_check; parity AT-042): the fields the
-- client confirmed or corrected written over the record (only the name, the CPF, the birth date, the nationality, the
-- marital status and the profession, each checked as the record checks it), the step kept or ended, the record marked
-- as checked by the client, the answer about the firm's broadcasts registered (D35), the message written to the outbox,
-- and a person called when the step asks one.
create or replace function worker.data_check_apply(p_conversation uuid, p_result jsonb) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c msg.conversations;
  u jsonb := coalesce(p_result -> 'person', '{}'::jsonb);
  v_body text := nullif(btrim(coalesce(p_result ->> 'reply', '')), '');
  v_message uuid;
  v_team text := nullif(left(btrim(coalesce(p_result ->> 'call_team', '')), 300), '');
begin
  select * into c from msg.conversations x where x.id = p_conversation for update;
  if not found or c.person_id is null or c.holder = 'person' or c.last_inbound_at <= now() - interval '24 hours'
     or exists (select 1 from msg.stops s where s.org_id = c.org_id and s.wa_id = c.wa_id) then
    return false;
  end if;
  update core.people p
  set full_name = coalesce(nullif(left(btrim(u ->> 'full_name'), 160), ''), p.full_name),
      cpf = case when u ->> 'cpf' ~ '^[0-9]{11}$' then u ->> 'cpf' else p.cpf end,
      birth_date = case when u ->> 'birth_date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then (u ->> 'birth_date')::date
                        else p.birth_date end,
      nationality = coalesce(nullif(left(btrim(u ->> 'nationality'), 60), ''), p.nationality),
      marital_status = coalesce(nullif(left(btrim(u ->> 'marital_status'), 40), ''), p.marital_status),
      profession = coalesce(nullif(left(btrim(u ->> 'profession'), 120), ''), p.profession),
      data_checked_at = case when (p_result ->> 'checked')::boolean then now() else p.data_checked_at end,
      updated_at = now()
  where p.id = c.person_id;
  -- The answer about the firm's broadcasts (D35; AT-067), with the question exactly as it was asked; a new answer
  -- revokes the one before.
  if p_result -> 'authorization' ->> 'answer' in ('yes', 'no')
     and char_length(btrim(coalesce(p_result -> 'authorization' ->> 'question', ''))) between 10 and 1000 then
    update msg.authorizations set revoked_at = now(), revoked_how = 'new_answer'
    where org_id = c.org_id and wa_id = c.wa_id and revoked_at is null;
    insert into msg.authorizations (org_id, person_id, wa_id, channel, question, answer, message_id)
    values (c.org_id, c.person_id, c.wa_id, 'whatsapp', btrim(p_result -> 'authorization' ->> 'question'),
            p_result -> 'authorization' ->> 'answer',
            (select m.id from msg.messages m where m.conversation_id = c.id and m.direction = 'in'
             order by m.created_at desc, m.id desc limit 1));
  end if;
  insert into msg.conversation_flow (conversation_id, org_id, chat_step)
  values (c.id, c.org_id, case when jsonb_typeof(p_result -> 'step') = 'object'
                               then (p_result -> 'step') || jsonb_build_object('at', now()) end)
  on conflict (conversation_id) do update set chat_step = excluded.chat_step, updated_at = now();
  if v_body is not null then
    insert into msg.messages (org_id, conversation_id, number_id, direction, kind, body, state, author)
    values (c.org_id, c.id, c.number_id, 'out', 'text', left(v_body, 4096), 'queued', 'onejur')
    returning id into v_message;
    update msg.conversations
    set last_message_at = now(), last_preview = left(v_body, 200), last_direction = 'out', updated_at = now()
    where id = c.id;
    perform private.enqueue('msg.send', v_message::text, c.org_id, '{}'::jsonb, now());
  end if;
  -- The check ended with nothing for the team: the questions about the account may come (AT-043).
  if v_team is null and jsonb_typeof(p_result -> 'step') is distinct from 'object' then
    perform private.enqueue('msg.question', c.id::text, c.org_id, '{}'::jsonb, now() + interval '5 seconds');
  end if;
  if v_team is not null then
    perform private.record_event('conversation', c.id::text, c.org_id, 'conversation.called',
      jsonb_build_object('reason', v_team));
    update msg.conversation_flow
    set waits_team_since = coalesce(waits_team_since, now()), waits_reason = v_team, chat_step = null
    where conversation_id = c.id;
  end if;
  return true;
end
$$;
