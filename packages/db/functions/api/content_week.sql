-- The Hoje's "Conteúdo da semana" (parity MK-048): for a person of the firm, whether its Conteúdo is on and, when it
-- is, the pieces of its own areas of this week (Monday to Sunday, in Brasília: the day planned, or the day a published
-- one went out, as the Agenda draws them) with those from before it still waiting for a lawyer or to be published, each
-- with what the board says of where it stands (its art's state too). A module's area is read on the board once
-- chosen, never on the Hoje. Null for whoever is not of the firm.
create or replace function api.content_week() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.funnel_reader();
  v_from date := date_trunc('week', private.brasilia_today())::date;
begin
  if firm is null then
    return null;
  end if;
  if not exists (select 1 from mkt.settings s where s.org_id = firm and s.content_since is not null) then
    return jsonb_build_object('on', false);
  end if;
  return jsonb_build_object(
    'on', true,
    'from', v_from,
    'to', v_from + 6,
    'pieces', coalesce((
      select jsonb_agg(w.piece order by w.day, w.id)
      from (
        select p.id, x.day, jsonb_build_object(
                 'id', p.id, 'status', p.status, 'title', p.title, 'network', p.network, 'format', p.format,
                 'planned_on', p.planned_on, 'written_at', p.written_at, 'work', p.work,
                 'work_failed', p.work_failed_at is not null, 'check', p.check_result, 'art_state', p.art_state,
                 'approved_by_name', ap.display_name, 'published_at', p.published_at) as piece
        from mkt.content_pieces p
        left join core.firm_areas a on a.id = p.area_id
        left join ref.law_areas l on l.key = a.law_area
        left join core.profiles ap on ap.id = p.approved_by
        cross join lateral (
          select case when p.status = 'publicado' and p.published_at is not null
                      then (p.published_at at time zone 'America/Sao_Paulo')::date else p.planned_on end as day) x
        where p.org_id = firm and l.module_key is null and x.day is not null
          and ((p.status in ('em_fila', 'produzindo', 'em_validacao', 'aguardando', 'publicado')
                and x.day between v_from and v_from + 6)
               or (p.status in ('em_validacao', 'aguardando') and x.day < v_from))
        order by x.day, p.id
        limit 12
      ) w), '[]'::jsonb));
end
$$;
