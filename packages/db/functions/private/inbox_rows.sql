-- The firm's conversations as the attendance reads them (parity AT-020, AT-048, AT-053), for a person of the firm at
-- aal2: one filter (the window closing in 4 hours, waiting 2 hours, unread, OneJur's answer waiting for "Enviar", only
-- mine, a message that did not go, asked to stop), an area (a case of the person's in it), who holds it (OneJur, the
-- reader, a person of the firm or the firm's phone) and a search over the names (the firm's, the WhatsApp's, the
-- record's), the number and the words of the messages. The list (api.conversations_list) and the counts of its views
-- (api.conversations_counts) read this one set, so a count says how many its list holds under the same filters; each row
-- with what of it waits for the reader and why (private.team_owes_why), who holds it, since when the client waits and
-- whose turn that wait is, the area of their latest case and whether it came from an ad.
create or replace function private.inbox_rows(p_filter text, p_query text, p_area uuid, p_holder text)
returns table (id uuid, wa_id text, name text, person_id uuid, profile_name text, last_message_at timestamptz,
               last_preview text, last_direction text, unread int, holder text, held_by uuid, holder_name text,
               stopped boolean, waits_since timestamptz, wait_owner text, area text, from_ad boolean, owes text,
               created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  with q as (
    select nullif(btrim(coalesce(p_query, '')), '') as words,
           nullif(regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g'), '') as digits
  ),
  rows as (
    select c.*, coalesce(p.full_name, k.saved_name, c.profile_name) as shown, h.display_name as holder_name,
           exists (select 1 from msg.stops s where s.org_id = c.org_id and s.wa_id = c.wa_id) as is_stopped,
           -- Since when the client waits, and whose turn it is: their wait still open (AT-052).
           x.started_at as waiting, x.owner as waiting_owner,
           (select a.name from cases.parties y join cases.cases kk on kk.id = y.case_id
            join core.firm_areas a on a.id = kk.area_id
            where y.person_id = c.person_id order by kk.opened_at desc limit 1) as area_name,
           w.draft is not null as has_draft, private.team_owes_why(c.id) as owes_why
    from core.memberships me
    join msg.conversations c on c.org_id = me.org_id
    left join core.people p on p.id = c.person_id
    left join msg.contacts k on k.number_id = c.number_id and k.wa_id = c.wa_id
    left join core.profiles h on h.id = c.held_by
    left join msg.conversation_flow w on w.conversation_id = c.id
    left join lateral (select v.started_at, v.owner from msg.waits v
                       where v.conversation_id = c.id and v.ended_at is null and v.dropped_at is null
                       order by v.started_at limit 1) x on true
    where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
  )
  select r.id, r.wa_id, r.shown, r.person_id, r.profile_name, r.last_message_at, r.last_preview, r.last_direction,
         r.unread, r.holder, r.held_by, r.holder_name, r.is_stopped, r.waiting, r.waiting_owner, r.area_name,
         r.ad_referral is not null, r.owes_why, r.created_at
  from rows r, q
  where case coalesce(p_filter, '')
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
    and (p_area is null or exists (select 1 from cases.parties y join cases.cases kk on kk.id = y.case_id
                                   where y.person_id = r.person_id and kk.area_id = p_area))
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
$$;
