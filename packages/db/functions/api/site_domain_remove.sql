-- The firm's own domain taken out of its site (parity MK-061): the site stays on the platform's address, and the
-- server stops answering for the name within minutes.
create or replace function api.site_domain_remove() returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.site_publisher();
  d site.site_domains;
begin
  update site.site_domains x set removed_at = now(), removed_by = auth.uid(), next_check_at = null
  where x.org_id = firm and x.removed_at is null
  returning * into d;
  if d.id is null then
    raise exception 'no_domain' using errcode = 'P0002';
  end if;
  if d.state = 'live' then
    perform private.site_changed(firm);
  end if;
  perform private.enqueue('site.sync_disk', 'disk', null);
  perform private.record_audit('site.domain_removed', firm, 'site_domain', d.id::text,
    jsonb_build_object('host', d.host, 'was', d.state));
  perform private.site_attention(firm);
end
$$;
