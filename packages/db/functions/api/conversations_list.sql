-- The firm's conversations (parity AT-020, AT-048, AT-053): by view (all, waiting for the team, with OneJur), one filter (the window
-- closing in 4 hours, waiting 2 hours, unread, OneJur's answer waiting for "Enviar", only mine, a message that did not
-- go, asked to stop), an area (a case of the person's in it), who holds it (OneJur, the reader, a person of the firm or
-- the firm's phone), a search over the names (the firm's, the WhatsApp's, the record's), the number and the words of
-- the messages, and an order (the newest, or who waits the longest); each row with who holds it, since when the client
-- waits, the area of their latest case, whether it came from an ad and who wrote last; fifty a page, with the total.
drop function if exists api.conversations_list(text, int);
-- The rows gained whether the conversation came from an ad (AT-016), and the list the filters by area and by who holds
-- it (AT-048).
drop function if exists api.conversations_list(text, int, text, text, text);
drop function if exists api.conversations_list(text, int, text, text, text, uuid, text);
create or replace function api.conversations_list(p_view text, p_page int, p_filter text default null,
  p_query text default null, p_order text default null, p_area uuid default null, p_holder text default null)
returns table (id uuid, wa_id text, name text, person_id uuid, last_message_at timestamptz, last_preview text,
               last_direction text, unread int, holder text, held_by text, stopped boolean, waits_since timestamptz,
               area text, from_ad boolean, total bigint)
language sql stable security definer set search_path = ''
as $$
  with q as (
    select nullif(btrim(coalesce(p_query, '')), '') as words,
           nullif(regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g'), '') as digits
  ),
  rows as (
    select c.*, coalesce(p.full_name, k.saved_name, c.profile_name) as shown, h.display_name as holder_name,
           exists (select 1 from msg.stops s where s.org_id = c.org_id and s.wa_id = c.wa_id) as is_stopped,
           -- Since when the client waits: their wait still open (AT-052).
           (select x.started_at from msg.waits x
            where x.conversation_id = c.id and x.ended_at is null and x.dropped_at is null) as waiting,
           (select a.name from cases.parties x join cases.cases kk on kk.id = x.case_id
            join core.firm_areas a on a.id = kk.area_id
            where x.person_id = c.person_id order by kk.opened_at desc limit 1) as area_name,
           w.draft is not null as has_draft, private.team_owes(c.id) as team_owes
    from core.memberships me
    join msg.conversations c on c.org_id = me.org_id
    left join core.people p on p.id = c.person_id
    left join msg.contacts k on k.number_id = c.number_id and k.wa_id = c.wa_id
    left join core.profiles h on h.id = c.held_by
    left join msg.conversation_flow w on w.conversation_id = c.id
    where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
  )
  select r.id, r.wa_id, r.shown, r.person_id, r.last_message_at, r.last_preview, r.last_direction, r.unread, r.holder,
         r.holder_name, r.is_stopped, r.waiting, r.area_name, r.ad_referral is not null, count(*) over ()
  from rows r, q
  where case coalesce(p_view, 'todas')
          when 'equipe' then r.team_owes
          when 'onejur' then r.holder = 'onejur'
          else true
        end
    and case coalesce(p_filter, '')
          when 'janela' then r.last_inbound_at between now() - interval '24 hours' and now() - interval '20 hours'
          when 'espera' then r.waiting < now() - interval '2 hours'
          when 'nao_lidas' then r.unread > 0
          when 'rascunho' then r.has_draft
          when 'minhas' then r.held_by = auth.uid()
          when 'falhas' then exists (select 1 from msg.messages m where m.conversation_id = r.id and m.state = 'failed'
                                     and m.created_at > now() - interval '7 days')
          when 'pararam' then r.is_stopped
          else true
        end
    -- An area: a case of the person's in it (AT-048).
    and (p_area is null or exists (select 1 from cases.parties x join cases.cases kk on kk.id = x.case_id
                                   where x.person_id = r.person_id and kk.area_id = p_area))
    -- Who holds it: OneJur, the reader, the firm's phone, or a person of the firm by their id.
    and (p_holder is null
         or (p_holder = 'onejur' and r.holder = 'onejur')
         or (p_holder = 'phone' and r.holder = 'phone')
         or (p_holder = 'me' and r.held_by = auth.uid())
         or (p_holder ~ '^[0-9a-f-]{36}$' and r.held_by = p_holder::uuid))
    and (q.words is null
         or r.shown ilike '%' || replace(replace(q.words, '%', ''), '_', '') || '%'
         or r.profile_name ilike '%' || replace(replace(q.words, '%', ''), '_', '') || '%'
         or (q.digits is not null and char_length(q.digits) >= 4 and r.wa_id like '%' || q.digits || '%')
         or (char_length(q.words) >= 3 and exists (
               select 1 from msg.messages m where m.conversation_id = r.id
                 and m.body ilike '%' || replace(replace(q.words, '%', ''), '_', '') || '%'
                 -- A reminder of payment is found by its words only by who reads the books (FI-039).
                 and (m.notice_id is null or private.finance_reads() or not exists (
                   select 1 from ops.outbound_notices n where n.id = m.notice_id and n.kind = 'fin.bill_reminder')))))
  order by case when p_order = 'espera' then r.waiting end asc nulls last,
           r.last_message_at desc nulls last, r.created_at desc
  limit 50 offset (greatest(coalesce(p_page, 1), 1) - 1) * 50
$$;
