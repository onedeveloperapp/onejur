-- The week of a firm's site (parity MK-055, MK-059; site.weekly, I at week_at): the questions of the 30 days to the
-- Sunday before read of every area in use, once a week (mkt.topics_read; the subjects the articles are asked on), and
-- the site read as Google reads it (site.diagnose): the one OneJur published, else the one the firm has. A firm with
-- neither a site asked nor a site of its own has no week. Answers what it did.
create or replace function worker.site_weekly(p_org uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s site.sites;
  v_to date := date_trunc('week', private.brasilia_today())::date - 1;
  v_platform text := private.site_platform_host();
  v_url text;
  v_of text := 'current';
  v_next timestamptz;
begin
  select * into s from site.sites x where x.org_id = p_org for update;
  if not found then
    return 'gone';
  end if;
  if s.build_asked_at is null and s.current_url is null then
    update site.sites set week_at = null, updated_at = now() where org_id = p_org;
    return 'idle';
  end if;
  if s.week_at is not null and s.week_at > now() + interval '1 minute' then
    return 'early';
  end if;
  if s.build_asked_at is not null then
    insert into mkt.asked_topics (org_id, area_id, period_from, period_to)
    select p_org, a.id, v_to - 29, v_to from core.firm_areas a where a.org_id = p_org and a.removed_at is null
    on conflict (area_id, period_to) do nothing;
    perform private.enqueue('mkt.topics_read', t.id::text, p_org)
    from mkt.asked_topics t where t.org_id = p_org and t.period_to = v_to and t.state = 'due';
  end if;
  if s.published_version > 0 and s.taken_down_at is null and v_platform is not null then
    v_url := 'https://' || coalesce((select d.host from site.site_domains d
                                     where d.org_id = p_org and d.removed_at is null and d.state = 'live'),
                                    s.subdomain || '.' || v_platform);
    v_of := 'onejur';
  else
    v_url := s.current_url;
  end if;
  if v_url is not null then
    insert into site.site_diagnoses (org_id, url, of_site) values (p_org, v_url, v_of) on conflict do nothing;
    perform private.enqueue('site.diagnose', p_org::text, p_org);
  end if;
  v_next := coalesce(s.week_at, now());
  while v_next <= now() loop
    v_next := v_next + interval '7 days';
  end loop;
  update site.sites set week_at = v_next, updated_at = now() where org_id = p_org;
  perform private.enqueue('site.weekly', p_org::text, p_org, '{}'::jsonb, v_next);
  return 'week';
end
$$;
