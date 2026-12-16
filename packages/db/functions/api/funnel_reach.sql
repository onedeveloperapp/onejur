-- How many of the month's leads of an area reached each of its stages (parity MK-007): by the furthest stage each card
-- reached, which a move a person undid gives back, and a case opened reached them all; with the month's cases and
-- losses. The area is picked as api.funnel_board picks it. Null for whoever is not of the firm.
create or replace function api.funnel_reach(p_area uuid default null, p_month date default null) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.funnel_reader();
  a core.firm_areas;
  v_month date := date_trunc('month', coalesce(p_month, private.brasilia_today()))::date;
  v_from timestamptz;
  v_to timestamptz;
begin
  if firm is null then
    return null;
  end if;
  v_from := private.brasilia_start(v_month);
  v_to := private.brasilia_start((v_month + interval '1 month')::date);
  a := private.funnel_area_of(firm, p_area);
  return (
    with cohort as (
      select f.outcome, far.position as far_position
      from mkt.funnel_cards f join mkt.funnel_stages far on far.id = f.furthest_stage_id
      where f.org_id = firm and f.area_id = a.id and f.created_at >= v_from and f.created_at < v_to
    )
    select jsonb_build_object(
      'month', v_month,
      'area_id', a.id,
      'stages', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name,
                                             'reached', (select count(*) from cohort c
                                                         where c.outcome = 'won' or c.far_position >= s.position))
                                           order by s.position, s.created_at)
                          from mkt.funnel_stages s where s.area_id = a.id and s.removed_at is null), '[]'::jsonb),
      'leads', (select count(*) from cohort),
      'won', (select count(*) from cohort where outcome = 'won'),
      'lost', (select count(*) from cohort where outcome = 'lost')));
end
$$;
