-- OneJur keeps the firm's map in step with what it knows of the firm (parity MK-056): after the build is asked and
-- whenever a fact the site shows changes (an area, a member's yes, a vacancy, an article). Only for a site being built.
create or replace function private.site_map_soon(p_org uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if exists (select 1 from site.sites s where s.org_id = p_org and s.build_asked_at is not null) then
    perform private.enqueue('site.map_sync', p_org::text, p_org);
  end if;
end
$$;
