-- The people the attendant referred to a colleague in a month, Brasília's (D37, parity MK-080), for the Atendente page
-- the Funil's line opens: how many people, the same count as the Funil's, and the newest 200 of them, each with the
-- referrals of the month (the area and the colleague) and the last one's moment. Of the reader's firm only, with the
-- second factor; null for whoever is not of the firm.
create or replace function api.referrals_month(p_month date) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with span as (
    select date_trunc('month', p_month)::date as month,
           private.brasilia_start(date_trunc('month', p_month)::date) as from_at,
           private.brasilia_start((date_trunc('month', p_month) + interval '1 month')::date) as to_at
  ), firm as (
    select me.org_id from core.memberships me
    where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok() and p_month is not null
  ), month_referrals as (
    select r.conversation_id, r.created_at, r.id, c.name as colleague, l.name as area
    from msg.referrals r
    join firm on firm.org_id = r.org_id
    cross join span
    join msg.colleagues c on c.id = r.colleague_id
    join ref.law_areas l on l.key = r.law_area
    where r.created_at >= span.from_at and r.created_at < span.to_at
  ), people as (
    select x.conversation_id, max(x.created_at) as at,
           jsonb_agg(jsonb_build_object('area', x.area, 'colleague', x.colleague, 'at', x.created_at)
                     order by x.created_at, x.id) as lines
    from month_referrals x group by x.conversation_id
  )
  select jsonb_build_object(
    'month', (select month from span),
    'people', (select count(*) from people),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                                'conversation', p.conversation_id, 'at', p.at, 'lines', p.lines,
                                'contact', coalesce(pe.full_name, v.profile_name, v.wa_id))
                              order by p.at desc, p.conversation_id)
                       from (select * from people order by at desc, conversation_id limit 200) p
                       join msg.conversations v on v.id = p.conversation_id
                       left join core.people pe on pe.id = v.person_id), '[]'::jsonb))
  from firm;
$$;
