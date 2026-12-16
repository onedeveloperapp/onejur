-- What OneJur reads to write a message of remarketing (mkt.followup_send; parity MK-015; atendimento.retomada): the
-- firm's name, its attendant's and the profile it approved (the tone, the treatment, what to avoid), the stage the card
-- stands at, the contact's name (the person's, else the one on their WhatsApp), and the conversation's last twenty
-- messages with who wrote each (an audio by its transcript). Null when the card or its conversation is gone.
create or replace function worker.followup_write_target(p_card uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', f.org_id,
    'firm', (select x.name from core.firms x where x.id = f.org_id),
    'attendant', (select st.attendant_name from msg.settings st where st.org_id = f.org_id),
    'profile', (select p.profile from core.firm_personalities p where p.org_id = f.org_id and p.status = 'approved'),
    'stage', s.name,
    'name', coalesce((select p.full_name from core.people p where p.id = c.person_id), c.profile_name),
    'messages', coalesce((select jsonb_agg(x.m order by x.at, x.id) from (
        select m.created_at as at, m.id,
               jsonb_build_object('who', case m.author when 'client' then 'pessoa' when 'onejur' then 'onejur'
                                                      else 'escritorio' end,
                                  'kind', m.kind,
                                  'body', coalesce(m.body,
                                                   case when m.kind = 'audio' and m.transcript_state = 'ready'
                                                          then '(áudio) ' || m.transcript end)) as m
        from msg.messages m where m.conversation_id = c.id
        order by m.created_at desc, m.id desc limit 20) x), '[]'::jsonb))
  from mkt.funnel_cards f
  join mkt.funnel_stages s on s.id = f.stage_id
  join msg.conversations c on c.id = f.conversation_id
  where f.id = p_card
$$;
