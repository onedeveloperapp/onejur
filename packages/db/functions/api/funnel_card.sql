-- A card's panel (parity MK-004): the card as the board draws it, with its area; the stages of the area and the names
-- of every stage its timeline names (a stage taken out keeps its name); its timeline, newest first, with who did each
-- act (null: OneJur) and the excerpt OneJur read; the platform's reasons and the firm's own; and what the person may
-- do. Null when the card is not of the person's firm.
create or replace function api.funnel_card(p_card uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.funnel_reader();
  f mkt.funnel_cards;
begin
  select * into f from mkt.funnel_cards x where x.id = p_card and x.org_id = firm;
  if firm is null or f.id is null then
    return null;
  end if;
  return jsonb_build_object(
    'card', private.funnel_card_view(f),
    'area', (select jsonb_build_object('id', a.id, 'name', a.name) from core.firm_areas a where a.id = f.area_id),
    'stages', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'key', s.key, 'name', s.name)
                                         order by s.position, s.created_at)
                        from mkt.funnel_stages s where s.area_id = f.area_id and s.removed_at is null), '[]'::jsonb),
    'names', coalesce((select jsonb_object_agg(s.id, s.name) from mkt.funnel_stages s where s.area_id = f.area_id),
                      '{}'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('kind', e.kind, 'at', e.at, 'by', p.display_name,
                                                            'by_one', e.actor_id is null, 'detail', e.detail)
                                         order by e.at desc, e.id desc)
                        from (select * from ops.entity_events x
                              where x.entity_type = 'funnel_card' and x.entity_id = f.id::text and x.org_id = firm
                              order by x.at desc, x.id desc limit 40) e
                        left join core.profiles p on p.id = e.actor_id), '[]'::jsonb),
    'reasons', coalesce((select private.knobs()) #> '{funnel,loss_reasons}', '[]'::jsonb),
    'firm_reasons', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name) order by r.position, r.created_at)
                              from mkt.funnel_loss_reasons r where r.org_id = firm and r.removed_at is null), '[]'::jsonb),
    'may', jsonb_build_object('move', current_setting('app.visit', true) is distinct from 'on'));
end
$$;
