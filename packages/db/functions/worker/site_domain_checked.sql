-- What OneJur read of a firm's own domain (parity MK-061; site.domain_check), kept in the transaction that ends the
-- job. p_result {provider, mx, seen, problem, pointing, live}: who serves the domain, its e-mail entries (the first
-- reading keeps them as they were when given), what the name points to, why it does not point (elsewhere, the bare
-- domain, no answer), whether it points to the site and whether the site answers by it. The name is read again in ten
-- minutes for its first three days and once a day after, or once live. Seen live, who gave it is told and a published
-- site is built again with it as its address (and again on the platform's when it stops pointing); seen elsewhere,
-- and with its e-mail entries changed, they are told once. Answers where it stands.
create or replace function worker.site_domain_checked(p_domain uuid, p_result jsonb) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  d site.site_domains;
  s site.sites;
  w jsonb := (select x.value from ref.settings x where x.key = 'site_work');
  v_mx jsonb := case when jsonb_typeof(p_result -> 'mx') = 'array' then p_result -> 'mx' end;
  v_problem text := nullif(p_result ->> 'problem', '');
  v_state text;
  v_next timestamptz;
  v_was text;
  v_was_problem text;
begin
  select * into d from site.site_domains x where x.id = p_domain for update;
  if not found or d.removed_at is not null then
    return 'gone';
  end if;
  if jsonb_typeof(p_result) is distinct from 'object'
     or (v_problem is not null and v_problem not in ('elsewhere', 'apex', 'no_answer'))
     or (v_mx is not null and (jsonb_array_length(v_mx) > 20 or octet_length(v_mx::text) > 4000)) then
    raise exception 'output_invalid' using errcode = '22023';
  end if;
  select * into s from site.sites x where x.org_id = d.org_id for update;
  v_was := d.state;
  v_was_problem := d.problem;
  v_state := case when coalesce((p_result ->> 'live')::boolean, false) then 'live'
                  when coalesce((p_result ->> 'pointing')::boolean, false) then 'pointing'
                  else 'waiting' end;
  v_next := case
    when v_state = 'live' or d.created_at < now() - interval '3 days'
      then now() + make_interval(hours => coalesce((w ->> 'domain_live_hours')::int, 24))
    else now() + make_interval(mins => coalesce((w ->> 'domain_wait_minutes')::int, 10)) end;
  update site.site_domains
  set state = v_state, dns_provider = left(nullif(btrim(coalesce(p_result ->> 'provider', '')), ''), 80),
      mx_before = coalesce(mx_before, v_mx), mx_now = coalesce(v_mx, mx_now),
      seen = left(nullif(btrim(coalesce(p_result ->> 'seen', '')), ''), 300),
      problem = case when v_state = 'waiting' then v_problem end, checked_at = now(), next_check_at = v_next,
      pointing_at = case when v_state <> 'waiting' then coalesce(pointing_at, now()) else pointing_at end,
      live_at = case when v_state = 'live' then coalesce(live_at, now()) else live_at end
  where id = d.id
  returning * into d;
  perform private.enqueue('site.domain_check', d.id::text, d.org_id, '{}'::jsonb, v_next);
  if (v_state = 'waiting') <> (v_was = 'waiting') then
    perform private.enqueue('site.sync_disk', 'disk', null);
  end if;
  if (v_state = 'live') <> (v_was = 'live') then
    if v_state = 'live' and d.created_by is not null then
      perform private.notify(d.created_by, d.org_id, 'site', 'marketing.bell_site_domain_live',
        'site.domain_live:' || d.id::text, jsonb_build_object('host', d.host), '/marketing/site');
    end if;
    if v_state = 'live' then
      perform private.record_work('site.domain_pointed', d.org_id, null, 'site_domain', d.id::text);
    end if;
    -- The published site's own address changes: OneJur builds it again with the new one.
    if s.published_version > 0 and s.taken_down_at is null and s.publish_asked_version = s.published_version then
      update site.sites set publish_asked_version = published_version + 1, updated_at = now()
      where org_id = d.org_id;
      perform private.enqueue('site.build', d.org_id::text, d.org_id);
    end if;
  end if;
  if v_problem = 'elsewhere' and v_was_problem is distinct from 'elsewhere' and d.created_by is not null then
    perform private.notify(d.created_by, d.org_id, 'site', 'marketing.bell_site_domain_elsewhere',
      'site.domain_elsewhere:' || d.id::text, jsonb_build_object('host', d.host), '/marketing/site');
  end if;
  if d.mx_before is not null and d.mx_now is not null and d.created_by is not null
     and (select coalesce(jsonb_agg(e order by e), '[]'::jsonb) from jsonb_array_elements_text(d.mx_before) e)
         is distinct from (select coalesce(jsonb_agg(e order by e), '[]'::jsonb)
                           from jsonb_array_elements_text(d.mx_now) e) then
    perform private.notify(d.created_by, d.org_id, 'site', 'marketing.bell_site_domain_mail',
      'site.domain_mail:' || d.id::text, jsonb_build_object('host', d.host), '/marketing/site');
  end if;
  perform private.site_stage_sync(d.org_id);
  perform private.site_attention(d.org_id);
  return v_state;
end
$$;
