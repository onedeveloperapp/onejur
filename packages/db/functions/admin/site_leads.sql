-- The contacts the site received (parity SP-030, the part that stays: D5, D13): 50 a page, the newest first, with
-- whether someone of OneJur's team answered; for the operator alone.
create or replace function admin.site_leads(p_page int) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_page int := greatest(coalesce(p_page, 1), 1);
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'total', (select count(*)::int from pub.leads),
    'waiting', (select count(*)::int from pub.leads l where l.state = 'new'),
    'page', v_page,
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'email', l.email,
                                                           'message', l.message, 'state', l.state,
                                                           'created_at', l.created_at, 'answered_at', l.answered_at,
                                                           'answered_by', (select p.display_name from core.profiles p
                                                                           where p.id = l.answered_by))
                                        order by l.created_at desc)
                       from (select * from pub.leads x order by x.created_at desc
                             offset (v_page - 1) * 50 limit 50) l), '[]'::jsonb));
end
$$;
