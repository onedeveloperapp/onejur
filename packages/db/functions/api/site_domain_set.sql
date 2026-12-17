-- The firm's own domain for its site (parity MK-061): a name of three parts or more (www and the domain), never one of
-- the platform's nor one another firm gave. It replaces the one given before. OneJur reads its DNS within minutes
-- (site.domain_check): who serves it and its e-mail entries, kept to warn if they change, and where the name points.
create or replace function api.site_domain_set(p_host text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.site_publisher();
  v_host text := lower(btrim(coalesce(p_host, '')));
  v_platform text := private.site_platform_host();
  v_id uuid;
  v_old uuid;
begin
  v_host := regexp_replace(regexp_replace(v_host, '^https?://', ''), '[/:].*$', '');
  v_host := rtrim(v_host, '.');
  if v_host !~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?){2,}$'
     or char_length(v_host) > 200 then
    raise exception 'host_invalid' using errcode = '22023';
  end if;
  if (v_platform is not null and (v_host = v_platform or v_host like '%.' || v_platform))
     or v_host like '%.onejur.com.br' or v_host = 'onejur.com.br' then
    raise exception 'host_platform' using errcode = '22023';
  end if;
  perform private.site_open(firm);
  select d.id into v_old from site.site_domains d where d.org_id = firm and d.removed_at is null for update;
  if v_old is not null and exists (select 1 from site.site_domains d where d.id = v_old and d.host = v_host) then
    return v_old;
  end if;
  if exists (select 1 from site.site_domains d where d.host = v_host and d.removed_at is null and d.org_id <> firm) then
    raise exception 'host_taken' using errcode = '23505';
  end if;
  if v_old is not null then
    update site.site_domains set removed_at = now(), removed_by = auth.uid(), next_check_at = null where id = v_old;
  end if;
  insert into site.site_domains (org_id, host, next_check_at, created_by)
  values (firm, v_host, now(), auth.uid())
  returning id into v_id;
  perform private.enqueue('site.domain_check', v_id::text, firm);
  if v_old is not null then
    perform private.site_changed(firm);
    perform private.enqueue('site.sync_disk', 'disk', null);
  end if;
  perform private.record_audit('site.domain_set', firm, 'site_domain', v_id::text,
    jsonb_build_object('host', v_host, 'replaced', v_old));
  perform private.site_attention(firm);
  return v_id;
end
$$;
