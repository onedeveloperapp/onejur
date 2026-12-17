-- The firm's site, made at the first ask (the build, or a reading of the site it has; parity MK-055, MK-056): its label
-- on the platform's domain from the firm's name, the next free one when it is taken, never one the platform keeps.
-- Returns the row, locked.
create or replace function private.site_open(p_org uuid) returns site.sites
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s site.sites;
  v_base text;
  v_label text;
  n int := 1;
begin
  select * into s from site.sites x where x.org_id = p_org for update;
  if found then
    return s;
  end if;
  v_base := left(btrim(private.site_slug((select f.name from core.firms f where f.id = p_org)), '-'), 36);
  v_base := btrim(v_base, '-');
  if char_length(v_base) < 2 then
    v_base := 'escritorio';
  end if;
  v_label := v_base;
  while exists (select 1 from site.sites x where x.subdomain = v_label)
        or v_label in ('www', 'app', 'api', 'admin', 'mail', 'smtp', 'onejur', 'site', 'sites', 'static', 'cdn',
                       'status', 'painel', 'beta', 'ns1', 'ns2', 'ftp', 'blog', 'ajuda', 'dev', 'staging') loop
    n := n + 1;
    v_label := v_base || '-' || n;
  end loop;
  insert into site.sites (org_id, subdomain) values (p_org, v_label) returning * into s;
  return s;
end
$$;
