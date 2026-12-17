-- The firm's board (parity TR-027, TR-029): its columns, the people of the firm, and the open tasks of the view the address
-- names (all, mine, late: past their day; week: from today to six days ahead; one: OneJur's own work), of one person
-- or of nobody, at most a thousand in the board's order; with the count of each view and of the done ones, so the screen's
-- numbers match its lists. The tasks done in the last days (seven unless the knob says otherwise) stay in their done
-- column, of the same person or nobody, in the views that are not of a day (all, mine, one), the latest first: a done
-- column always empty said nothing of the work just done. Everybody of the firm reads it; a support visit only reads.
-- Null for anybody else.
create or replace function api.task_board(p_view text, p_person text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.task_reader();
  today date := private.brasilia_today();
  v_view text := case when p_view in ('all', 'mine', 'late', 'week', 'one') then p_view else 'all' end;
  v_person uuid := case when p_person ~ '^[0-9a-f-]{36}$' then p_person::uuid end;
  v_nobody boolean := coalesce(p_person = 'ninguem', false);
  v_most int := coalesce(((select private.knobs()) -> 'tasks' ->> 'board_most')::int, 1000);
  v_done_days int := coalesce(((select private.knobs()) -> 'tasks' ->> 'board_done_days')::int, 7);
begin
  if firm is null then
    return null;
  end if;
  return jsonb_build_object(
    'today', today::text,
    'me', auth.uid(),
    'decides', private.decides(),
    'columns', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'stage', c.stage,
                                                             'position', c.position) order by c.position, c.id)
                         from work.task_columns c where c.org_id = firm), '[]'::jsonb),
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id,
                                                            'name', nullif(btrim(p.display_name), ''),
                                                            'function', m.firm_function)
                                         order by lower(coalesce(p.display_name, '')), m.user_id)
                        from core.memberships m join core.profiles p on p.id = m.user_id
                        where m.org_id = firm), '[]'::jsonb),
    'counts', (select jsonb_build_object(
        'all', count(*),
        'mine', count(*) filter (where t.owner_id = auth.uid()),
        'late', count(*) filter (where not t.by_one and t.due_on < today),
        'week', count(*) filter (where not t.by_one and t.due_on between today and today + 6),
        'one', count(*) filter (where t.by_one),
        'nobody', count(*) filter (where not t.by_one and t.owner_id is null),
        'person', count(*) filter (where v_person is not null and t.owner_id = v_person))
      from work.tasks t where t.org_id = firm and t.done_at is null),
    'done', (select count(*) from work.tasks t where t.org_id = firm and t.done_at is not null),
    'shown_most', v_most,
    'done_days', v_done_days,
    'cards', coalesce((select jsonb_agg(private.task_card(x)
                                        order by x.done_at is not null, x.done_at desc, x.position, x.id) from (
        (select t.* from work.tasks t
         where t.org_id = firm and t.done_at is null
           and case v_view
                 when 'mine' then t.owner_id = auth.uid()
                 when 'late' then not t.by_one and t.due_on < today
                 when 'week' then not t.by_one and t.due_on between today and today + 6
                 when 'one' then t.by_one
                 else true end
           and (v_person is null or t.owner_id = v_person)
           and (not v_nobody or (t.owner_id is null and not t.by_one))
         order by t.position, t.id
         limit v_most)
        union all
        (select t.* from work.tasks t
         where t.org_id = firm and t.done_at >= now() - make_interval(days => v_done_days)
           and v_view in ('all', 'mine', 'one')
           and case v_view
                 when 'mine' then t.owner_id = auth.uid()
                 when 'one' then t.by_one
                 else true end
           and (v_person is null or t.owner_id = v_person)
           and (not v_nobody or (t.owner_id is null and not t.by_one))
         order by t.done_at desc, t.id
         limit v_most)) x), '[]'::jsonb));
end
$$;
