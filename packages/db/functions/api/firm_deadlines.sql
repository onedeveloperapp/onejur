-- The deadlines of the firm (parity TB-046): what waits for a confirmation first; then the next ones by their day, the
-- past ones still open, those to be seen again and the done ones. With the count of each view, matching its list.
create or replace function api.firm_deadlines(p_view text default 'proximos', p_limit int default 100) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.court_reader();
  today date := private.brasilia_today();
  v_limit int := least(greatest(coalesce(p_limit, 100), 1), 300);
begin
  if firm is null then
    return null;
  end if;
  return jsonb_build_object(
    'view', p_view, 'today', today,
    'counts', (select jsonb_build_object(
      'confirmar', count(*) filter (where d.status = 'to_confirm'),
      'proximos', count(*) filter (where d.status = 'open' and d.confirmed_on >= today),
      'vencidos', count(*) filter (where d.status = 'open' and d.confirmed_on < today),
      'rever', count(*) filter (where d.status = 'review'),
      'contando', count(*) filter (where d.status = 'counting'),
      'concluidos', count(*) filter (where d.status = 'done'))
      from lawsuits.deadlines d where d.org_id = firm),
    'items', coalesce((
      select jsonb_agg(private.deadline_row(d) order by coalesce(d.confirmed_on, d.due_on) nulls last, d.created_at)
      from (
        select x.* from lawsuits.deadlines x
        where x.org_id = firm
          and case coalesce(p_view, 'proximos')
                when 'confirmar' then x.status = 'to_confirm'
                when 'proximos' then x.status = 'open' and x.confirmed_on >= today
                when 'vencidos' then x.status = 'open' and x.confirmed_on < today
                when 'rever' then x.status = 'review'
                when 'contando' then x.status = 'counting'
                when 'concluidos' then x.status = 'done'
                else x.status <> 'cancelled' end
        order by case when p_view = 'concluidos' then x.done_at end desc nulls last,
                 coalesce(x.confirmed_on, x.due_on) nulls last, x.created_at
        limit v_limit) d), '[]'::jsonb),
    'can_confirm', private.firm_function() in ('socio', 'controladoria')
                   and current_setting('app.visit', true) is distinct from 'on',
    'can_write', current_setting('app.visit', true) is distinct from 'on');
end
$$;
