-- OneJur plans a firm's weeks again now (mkt.content_plan): its Conteúdo set up, an area read, a day freed.
create or replace function private.content_plan_soon(p_org uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update mkt.settings set plan_at = now() where org_id = p_org and content_since is not null;
  if found then
    perform private.enqueue('mkt.content_plan', p_org::text, p_org);
  end if;
end
$$;
