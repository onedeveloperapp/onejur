-- Takes the firm's site down (parity MK-060), at aal2, by who publishes: the server stops serving it within minutes
-- (site.sync_disk); publishing again brings it back.
create or replace function api.site_take_down() returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.site_publisher();
begin
  update site.sites set taken_down_at = now(), taken_down_by = auth.uid(), changed_at = null, updated_at = now()
  where org_id = firm and taken_down_at is null and published_version > 0;
  if not found then
    raise exception 'not_published' using errcode = '22023';
  end if;
  perform private.enqueue('site.sync_disk', 'disk', null);
  perform private.record_audit('site.taken_down', firm, 'site', firm::text, '{}'::jsonb);
  perform private.site_stage_sync(firm);
  perform private.site_attention(firm);
end
$$;
