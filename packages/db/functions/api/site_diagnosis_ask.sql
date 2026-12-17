-- A reading of a site now (parity MK-055): of the address given, or of the site OneJur published, or of the one the
-- firm has. Read as Google and the AI search engines read it, its report kept (site.diagnose); one at a time per firm.
-- Given an address, it becomes the site the firm has, when the firm had none. Returns the reading.
create or replace function api.site_diagnosis_ask(p_url text default null) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.site_publisher();
  s site.sites;
  v_url text := nullif(lower(btrim(coalesce(p_url, ''))), '');
  v_platform text := private.site_platform_host();
  v_live text;
  v_of text := 'current';
  v_id uuid;
begin
  if v_url is not null and v_url !~ '^https?://' then
    v_url := 'https://' || v_url;
  end if;
  if v_url is not null and (char_length(v_url) > 300
                            or v_url !~ '^https?://[a-z0-9.-]+\.[a-z]{2,}(/[^[:space:]]*)?$') then
    raise exception 'url_invalid' using errcode = '22023';
  end if;
  s := private.site_open(firm);
  v_live := case
    when s.published_version > 0 and s.taken_down_at is null then
      coalesce((select 'https://' || d.host from site.site_domains d
                where d.org_id = firm and d.removed_at is null and d.state = 'live'),
               case when v_platform is not null then 'https://' || s.subdomain || '.' || v_platform end)
  end;
  if v_url is null then
    v_url := coalesce(v_live, s.current_url);
  end if;
  if v_url is null then
    raise exception 'url_missing' using errcode = '22023';
  end if;
  if v_live is not null and split_part(split_part(v_url, '://', 2), '/', 1) = split_part(v_live, '://', 2) then
    v_of := 'onejur';
  elsif s.current_url is null then
    update site.sites set current_url = v_url, current_from = 'person', updated_at = now() where org_id = firm;
  end if;
  select x.id into v_id from site.site_diagnoses x where x.org_id = firm and x.state = 'waiting';
  if v_id is null then
    insert into site.site_diagnoses (org_id, url, of_site, asked_by)
    values (firm, v_url, v_of, auth.uid())
    returning id into v_id;
  end if;
  perform private.enqueue('site.diagnose', firm::text, firm);
  perform private.record_audit('site.diagnosis_asked', firm, 'site_diagnosis', v_id::text,
    jsonb_build_object('of', v_of));
  return v_id;
end
$$;
