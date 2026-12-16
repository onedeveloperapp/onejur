-- The Remarketing of an area for a person of the firm (parity MK-017, MK-020): the firm's own areas with a board, by name
-- (a module's area has none until the module's stages exist, so the page opens on the firm's own); the area read (the
-- one asked for, else the first, never an empty page) and whether it has a published script; its stages with the rule
-- each one saved (the page reads each stage's rule by the rule remarketing-v1, with the platform's proposal); the
-- month's numbers (Brasília's): the messages that went and to how many people, how many of them answered after one,
-- and the cards OneJur lost for the silence; the cards in remarketing now, the next to change first; the reasons a card
-- is lost with; the firm's number (past the 24 hours of WhatsApp nothing goes, D55); and what the person may do. Null
-- for whoever is not of the firm.
create or replace function api.remarketing(p_area uuid default null, p_month date default null) returns jsonb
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
  return jsonb_build_object(
    'month', v_month,
    'areas', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name) order by lower(x.name), x.id)
                       from core.firm_areas x
                       where x.org_id = firm and x.removed_at is null
                         and exists (select 1 from mkt.funnel_stages s where s.area_id = x.id and s.removed_at is null)),
                      '[]'::jsonb),
    'area', case when a.id is not null then jsonb_build_object('id', a.id, 'name', a.name,
      'script', exists (select 1 from core.area_scripts s where s.area_id = a.id and s.status = 'published')) end,
    'proposal', (select private.knobs()) -> 'remarketing',
    'stages', coalesce((select jsonb_agg(jsonb_build_object(
                          'id', s.id, 'key', s.key, 'name', s.name,
                          'proposed', s.key is not null
                            and exists (select 1 from core.area_scripts x where x.area_id = a.id and x.status = 'published'),
                          'saved', case when s.followup_enabled is not null then jsonb_build_object(
                            'enabled', s.followup_enabled, 'steps', to_jsonb(s.followup_steps),
                            'loseAfter', s.followup_lose_after, 'loseReason', s.followup_lose_reason) end,
                          'by', p.display_name, 'at', s.followup_at,
                          'live', (select count(*) from mkt.funnel_cards f where f.stage_id = s.id and f.outcome is null
                                     and f.followup_state in ('waiting', 'ending')))
                          order by s.position, s.created_at)
                        from mkt.funnel_stages s left join core.profiles p on p.id = s.followup_by
                        where s.area_id = a.id and s.removed_at is null), '[]'::jsonb),
    'numbers', (select jsonb_build_object(
        'sent', count(*),
        'people', count(distinct n.subject_id),
        'answered', count(distinct n.subject_id) filter (where exists (
          select 1 from msg.messages m where m.conversation_id = f.conversation_id and m.direction = 'in'
            and m.created_at > n.reserved_at)),
        'lost', (select count(distinct e.entity_id) from ops.entity_events e
                 join mkt.funnel_cards g on g.id::text = e.entity_id and g.area_id = a.id
                 where e.org_id = firm and e.entity_type = 'funnel_card' and e.kind = 'funnel.lost'
                   and e.detail ->> 'by' = 'remarketing' and e.at >= v_from and e.at < v_to))
      from ops.outbound_notices n
      join mkt.funnel_cards f on f.id::text = n.subject_id and f.area_id = a.id
      where n.org_id = firm and n.kind = 'mkt.remarketing' and n.subject_type = 'funnel_card'
        and n.state not in ('skipped', 'failed') and n.reserved_at >= v_from and n.reserved_at < v_to),
    'live', coalesce((select jsonb_agg(private.funnel_card_view(f) || jsonb_build_object('stage', s.name)
                                       order by coalesce(f.followup_next_at, f.followup_lose_at), f.id)
                      from (select * from mkt.funnel_cards z
                            where z.org_id = firm and z.area_id = a.id and z.outcome is null
                              and z.followup_state in ('waiting', 'ending')
                            order by coalesce(z.followup_next_at, z.followup_lose_at), z.id
                            limit 100) f
                      join mkt.funnel_stages s on s.id = f.stage_id), '[]'::jsonb),
    'live_count', (select count(*) from mkt.funnel_cards z
                   where z.org_id = firm and z.area_id = a.id and z.outcome is null
                     and z.followup_state in ('waiting', 'ending')),
    'reasons', coalesce((select private.knobs()) #> '{funnel,loss_reasons}', '[]'::jsonb),
    'firm_reasons', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name) order by r.position, r.created_at)
                              from mkt.funnel_loss_reasons r where r.org_id = firm and r.removed_at is null), '[]'::jsonb),
    'number', (select n.provider from msg.numbers n where n.org_id = firm and n.state = 'active'
               order by n.created_at desc limit 1),
    'approval', (private.autonomy_mode(firm, 'reply_client')).mode = 'approval',
    'may', jsonb_build_object('rules', private.decides() and current_setting('app.visit', true) is distinct from 'on',
                              'act', current_setting('app.visit', true) is distinct from 'on'));
end
$$;
