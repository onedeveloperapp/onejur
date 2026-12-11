-- The first writing of the firm's profile, asked by OneJur itself once the firm says how it works (the step "Como
-- trabalha"): only for a firm with no version and no writing owed, so a person's own request or a profile already
-- written is never asked again. Called by api.save_operation, in its transaction.
create or replace function private.personality_first(p_org uuid, p_by uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if exists (select 1 from core.firm_personalities p where p.org_id = p_org)
     or exists (select 1 from core.personality_writings w where w.org_id = p_org) then
    return;
  end if;
  insert into core.personality_writings (org_id, asked_by) values (p_org, p_by)
  on conflict (org_id) do nothing;
  perform private.enqueue('core.personality', p_org::text, p_org);
end
$$;
