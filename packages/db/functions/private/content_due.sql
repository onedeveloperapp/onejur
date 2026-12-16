-- What waits for a person in the Conteúdo (parity MK-045, MK-046), one source for the commands that keep it and for the
-- hourly check: the pieces that wait for a lawyer's approval (mkt.peca_validacao), told to each lawyer the firm
-- listed, or to every lawyer of the firm at the OAB when it listed none; and the pieces approved that wait to be
-- published (mkt.peca_publicar), due on the first one's day. Each with how many. Of one firm, or of every firm.
create or replace function private.content_due(p_org uuid default null)
returns table (kind text, org_id uuid, subject_type text, subject_id text, for_user uuid, due_at timestamptz,
               late_at timestamptz, detail jsonb)
language sql stable security definer set search_path = ''
as $$
  with waiting as (
    select p.org_id, count(*) as n
    from mkt.content_pieces p
    where p.status = 'em_validacao' and (p_org is null or p.org_id = p_org)
    group by p.org_id
  ), approved as (
    select p.org_id, count(*) as n, min(p.planned_on) as first_day
    from mkt.content_pieces p
    where p.status = 'aguardando' and (p_org is null or p.org_id = p_org)
    group by p.org_id
  )
  select 'mkt.peca_validacao', w.org_id, 'firm', w.org_id::text, null::uuid, null::timestamptz, null::timestamptz,
         jsonb_build_object('count', w.n)
  from waiting w
  where not exists (select 1 from mkt.settings s where s.org_id = w.org_id and s.approvers = 'listed')
  union all
  select 'mkt.peca_validacao', w.org_id, 'person', u.user_id::text, u.user_id, null::timestamptz, null::timestamptz,
         jsonb_build_object('count', w.n)
  from waiting w
  join mkt.settings s on s.org_id = w.org_id and s.approvers = 'listed'
  cross join lateral unnest(s.approver_ids) as u (user_id)
  where private.content_may_approve(w.org_id, u.user_id)
  union all
  select 'mkt.peca_publicar', a.org_id, 'firm', a.org_id::text, null::uuid, private.brasilia_start(a.first_day),
         private.brasilia_start(a.first_day + 1), jsonb_build_object('count', a.n)
  from approved a
$$;
