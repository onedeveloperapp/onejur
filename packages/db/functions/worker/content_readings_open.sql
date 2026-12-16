-- Opens the week's readings of a firm's areas (parity MK-040; mkt.content_plan): for each area the firm chose, the
-- questions of the 30 days to the Sunday before, once a week; each new one goes to mkt.topics_read. Only for a firm
-- whose Conteúdo is set up. Answers how many it opened.
create or replace function worker.content_readings_open(p_org uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_to date := date_trunc('week', private.brasilia_today())::date - 1;
  v int;
begin
  if not exists (select 1 from mkt.settings s where s.org_id = p_org and s.content_since is not null) then
    return 0;
  end if;
  with opened as (
    insert into mkt.asked_topics (org_id, area_id, period_from, period_to)
    select p_org, a.area_id, v_to - 29, v_to from private.content_areas(p_org) a
    on conflict (area_id, period_to) do nothing
    returning id
  )
  select count(private.enqueue('mkt.topics_read', o.id::text, p_org))::int into v from opened o;
  return v;
end
$$;
