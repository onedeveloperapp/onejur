-- What happened in the platform, day by day, for the operator's console (parity OP-035; 9.10, item 10.9): the summary
-- of the last days asked (30; 400 at most) by the day of Brasília, with how many days ago each was, each event with
-- its words. It is folded once a day. Nothing of anyone is in it.
create or replace function admin.usage_daily(p_days integer default 30)
returns table (day date, ago integer, kind text, description text, actor text, is_test boolean, count integer)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_today date := private.brasilia_today();
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return query
  select d.day, v_today - d.day, d.kind, k.description, d.actor, d.is_test, sum(d.count)::int
  from analytics.usage_daily d
  join ref.usage_event_kinds k on k.kind = d.kind
  where d.day > v_today - least(greatest(coalesce(p_days, 30), 1), 400)
  group by d.day, d.kind, k.description, d.actor, d.is_test
  order by d.day, d.kind, d.actor, d.is_test;
end
$$;
