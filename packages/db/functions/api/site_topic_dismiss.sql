-- A subject set aside for the articles of the firm's site (parity MK-059): offered again only when the attendance asks
-- it more than now.
create or replace function api.site_topic_dismiss(p_area uuid, p_topic_key text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.site_publisher();
  t record;
begin
  select * into t from private.site_topics(firm) x where x.area_id = p_area and x.topic_key = p_topic_key;
  if t.topic_key is null then
    raise exception 'topic_unknown' using errcode = 'P0002';
  end if;
  insert into site.topic_dismissals (org_id, area_id, topic_key, asked, dismissed_by)
  values (firm, p_area, p_topic_key, t.asked, auth.uid())
  on conflict (org_id, area_id, topic_key) do update
  set asked = excluded.asked, dismissed_by = excluded.dismissed_by, dismissed_at = now();
  perform private.record_audit('site.topic_dismissed', firm, 'site_topic', p_area::text || ':' || p_topic_key,
    jsonb_build_object('asked', t.asked));
end
$$;
