-- A conversation and its latest messages (parity AT-020), fifty unless more are asked (up to five hundred), and whether
-- older ones exist, for a person of the firm at aal2: who it is, who holds it, what of it waits for the reader and why
-- (private.team_owes_why, the rule the list's rows read), whether the window to write freely is open and until when,
-- whether the person said SAIR, and each message with who wrote it (the client, a person of the firm, OneJur, OneJur's
-- answer a person approved, or the firm's phone), where it stands, the file a media was kept in (or that it is being
-- fetched, could not be fetched, or was refused) with an audio's transcript, and the step of a message of remarketing.
-- Null for a conversation not of the reader's firm.
drop function if exists api.conversation_thread(uuid);
create or replace function api.conversation_thread(p_conversation uuid, p_messages int default 50) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id, 'wa_id', c.wa_id, 'name', coalesce(p.full_name, k.saved_name, c.profile_name),
    'profile_name', c.profile_name, 'person_id', c.person_id, 'holder', c.holder,
    'held_by', (select h.display_name from core.profiles h where h.id = c.held_by),
    'held_by_me', c.held_by = auth.uid(),
    'unread', c.unread,
    'owes', private.team_owes_why(c.id),
    'window_until', case when c.last_inbound_at > now() - interval '24 hours' then c.last_inbound_at + interval '24 hours' end,
    'stopped', exists (select 1 from msg.stops s where s.org_id = c.org_id and s.wa_id = c.wa_id),
    'number_active', (select n.state = 'active' from msg.numbers n where n.id = c.number_id),
    'waits_team', (select jsonb_build_object('since', w.waits_team_since, 'reason', w.waits_reason)
                   from msg.conversation_flow w where w.conversation_id = c.id and w.waits_team_since is not null),
    'draft', (select jsonb_build_object('text', w.draft, 'at', w.draft_at, 'why', w.draft_why)
              from msg.conversation_flow w where w.conversation_id = c.id and w.draft is not null),
    -- The meeting with a lawyer that waits or comes next (AT-032), whether it began, and whether the reader says how the
    -- case goes on after it (a sócio, an advogado, or who manages the firm).
    'meeting', (select private.meeting_json(m.id) || jsonb_build_object('held', m.starts_at <= now())
                from work.client_meetings m
                where m.conversation_id = c.id
                  and (m.status in ('offered', 'to_person') or (m.status = 'scheduled' and m.ends_at > now() - interval '2 days'))
                order by m.status = 'scheduled', m.starts_at nulls first limit 1),
    'decides', private.firm_function() in ('socio', 'advogado') or private.firm_role() in ('owner', 'admin'),
    'cases', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'number', k.number) order by k.number)
                       from cases.parties x join cases.cases k on k.id = x.case_id
                       where x.person_id = c.person_id), '[]'::jsonb),
    -- The contact's card (AT-051): who the person is, where they live, and their cases with the area, the stage and the
    -- lawyer who answers for each.
    'contact', (select jsonb_build_object(
                  'name', p2.full_name, 'city', p2.city, 'uf', p2.uf, 'since', p2.created_at,
                  'cases', coalesce((select jsonb_agg(jsonb_build_object(
                                       'id', k.id, 'number', k.number, 'stage', k.stage, 'area', a.name,
                                       'lawyer', (select nullif(r.display_name, '') from core.profiles r
                                                  where r.id = k.responsible_id))
                                       order by k.opened_at desc)
                                     from cases.parties x join cases.cases k on k.id = x.case_id
                                     left join core.firm_areas a on a.id = k.area_id
                                     where x.person_id = p2.id), '[]'::jsonb),
                  -- "Inadimplente" by the books (FI-082), once the firm opened them, never the value; whether the
                  -- reader reads the books, for the way to them.
                  'overdue', p2.overdue_since is not null and private.finance_opened_on(p2.org_id) is not null,
                  'books', private.finance_reads())
                from core.people p2 where p2.id = c.person_id),
    -- The ad the conversation came from (AT-016): its title and kind, and when.
    'ad', case when c.ad_referral is not null then jsonb_build_object(
            'headline', c.ad_referral ->> 'headline', 'source_type', c.ad_referral ->> 'source_type', 'at', c.ad_at) end,
    -- Who the person said referred the firm (MK-033), and when they said it.
    'referral', (select jsonb_build_object('name', w.referred_by, 'at', w.referred_at)
                 from msg.conversation_flow w where w.conversation_id = c.id and w.referred_by is not null),
    -- The messages for later of the conversation that wait or could not go out (AT-050), whose, and whether the
    -- reader wrote them.
    'scheduled', coalesce((select jsonb_agg(jsonb_build_object(
                             'id', x.id, 'body', x.body, 'at', x.send_at, 'status', x.status, 'code', x.code,
                             'mine', x.author = auth.uid(),
                             'by', (select b.display_name from core.profiles b where b.id = x.author)) order by x.send_at)
                           from msg.scheduled_messages x
                           where x.conversation_id = c.id and x.status in ('waiting', 'failed')), '[]'::jsonb),
    -- What OneJur and the team did in the conversation (AT-049): a case opened, the team called, taken, given back, a
    -- link sent, a document joined, a referral; and what the Remarketing did to the person's cards of the Funil
    -- (atendimento-19, MK-016): a card lost for a silence after its last message, with the reason and whether a person
    -- may still undo it here (the card is lost by that very loss, no other card of its area open, never in a support
    -- visit, as api.remarketing_undo checks again), a card back because the person answered, and a loss a person undid,
    -- each with the stage it went back to. The latest fifty, with who.
    'events', coalesce((select jsonb_agg(x.v order by x.at, x.id) from (
        (select e.at, e.id, jsonb_build_object('id', e.id, 'kind', e.kind, 'at', e.at, 'detail', e.detail,
                                         'by', (select b.display_name from core.profiles b where b.id = e.actor_id)) as v
         from ops.entity_events e
         where e.org_id = c.org_id and e.entity_type = 'conversation' and e.entity_id = c.id::text
         order by e.at desc, e.id desc limit 50)
        union all
        (select e.at, e.id, jsonb_build_object('id', e.id, 'kind', e.kind, 'at', e.at,
                   'detail', jsonb_strip_nulls(jsonb_build_object(
                     'card', f.id, 'reason', e.detail ->> 'reason',
                     'stage', (select s.name from mkt.funnel_stages s
                               where s.id = (e.detail ->> 'stage')::uuid and s.org_id = f.org_id),
                     'undo', e.kind = 'funnel.lost' and f.outcome = 'lost' and f.followup_state = 'lost'
                             and f.closed_at = e.at
                             and coalesce(current_setting('app.visit', true), '') <> 'on'
                             and not exists (select 1 from mkt.funnel_cards o
                                             where o.area_id = f.area_id and o.conversation_id = f.conversation_id
                                               and o.outcome is null and o.id <> f.id))),
                   'by', (select b.display_name from core.profiles b where b.id = e.actor_id)) as v
         from mkt.funnel_cards f
         join ops.entity_events e on e.org_id = f.org_id and e.entity_type = 'funnel_card' and e.entity_id = f.id::text
         where f.conversation_id = c.id and f.org_id = c.org_id
           and ((e.kind in ('funnel.lost', 'funnel.reopened') and e.detail ->> 'by' = 'remarketing')
                or e.kind = 'remarketing.undone')
         order by e.at desc, e.id desc limit 50)
        order by 1 desc, 2 desc limit 50) x), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(jsonb_build_object(
                         'id', n.id, 'body', n.body, 'at', n.created_at,
                         'by', (select b.display_name from core.profiles b where b.id = n.author)) order by n.created_at)
                       from msg.notes n where n.conversation_id = c.id), '[]'::jsonb),
    -- Whether messages older than the ones read exist, for "Ver mensagens anteriores".
    'older', (select count(*) > least(greatest(coalesce(p_messages, 50), 50), 500)
              from (select 1 from msg.messages m where m.conversation_id = c.id
                    limit least(greatest(coalesce(p_messages, 50), 50), 500) + 1) o),
    'messages', coalesce((select jsonb_agg(x.m order by x.at, x.id) from (
        -- In the order OneJur received or wrote them: the vendor's time comes in whole seconds, and an answer would show
        -- above the message it answers, written in the same second.
        select m.created_at as at, m.id,
               jsonb_build_object('id', m.id, 'direction', m.direction, 'author', m.author, 'kind', m.kind,
                                  -- A reminder of payment (FI-039): which messages are reminders anybody of the firm
                                  -- knows, their value only who reads the books.
                                  'body', case when r.id is not null and not private.finance_reads() then null
                                              else m.body end,
                                  'reminder', r.id is not null,
                                  'state', m.state, 'error_code', m.error_code,
                                  'by', (select b.display_name from core.profiles b where b.id = m.sent_by),
                                  -- OneJur's answer a person sent as it was written: who approved it.
                                  'approved_by', (select b.display_name from core.profiles b where b.id = m.approved_by),
                                  'at', coalesce(m.wa_at, m.created_at),
                                  -- When OneJur received or wrote it, the order of the thread (AT-049).
                                  'received_at', m.created_at,
                                  -- A media the client sent (AT-012): the firm's file it was kept in, or where its
                                  -- fetching stands; an audio's transcript once heard.
                                  'media', case when m.kind in ('image', 'document', 'audio', 'video', 'sticker') then
                                             jsonb_build_object(
                                               'state', m.media_state,
                                               'file_id', (select f.id from docs.files f where f.id = m.media_file_id
                                                           and f.deleted_at is null),
                                               'name', (select f.name from docs.files f where f.id = m.media_file_id),
                                               'mime', (select f.mime from docs.files f where f.id = m.media_file_id),
                                               'bytes', (select f.bytes from docs.files f where f.id = m.media_file_id),
                                               'transcript', case when m.transcript_state = 'ready' then m.transcript end,
                                               'hearing', m.transcript_state = 'waiting') end,
                                  -- A retomada of the Funil (MK-019): its step and how many the rule has.
                                  'followup', case when f2.id is not null then jsonb_build_object(
                                                'step', (f2.params ->> 'step')::int,
                                                'total', (f2.params ->> 'total')::int) end,
                                  -- The answer that ended a client's wait says in how long, and whose (AT-049, AT-052).
                                  'answered', (select jsonb_build_object(
                                                 'seconds', greatest(0, floor(extract(epoch from w.ended_at - w.started_at)))::int,
                                                 'by', w.ended_by)
                                               from msg.waits w where w.end_message_id = m.id)) as m
        from msg.messages m
        left join ops.outbound_notices r on r.id = m.notice_id and r.kind = 'fin.bill_reminder'
        left join ops.outbound_notices f2 on f2.id = m.notice_id and f2.kind = 'mkt.remarketing'
        where m.conversation_id = c.id
        order by m.created_at desc, m.id desc limit least(greatest(coalesce(p_messages, 50), 50), 500)) x), '[]'::jsonb))
  from core.memberships me
  join msg.conversations c on c.org_id = me.org_id and c.id = p_conversation
  left join core.people p on p.id = c.person_id
  left join msg.contacts k on k.number_id = c.number_id and k.wa_id = c.wa_id
  where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
$$;
