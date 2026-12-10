-- Tells who manages the firm (titular and admins) that the team changed (parity ID-019: "o escritório é avisado"),
-- on the bell, each once by the source; never who did it. The words are the catalog's, with no name in them.
create or replace function private.team_notify(p_org uuid, p_message_key text, p_source text, p_except uuid[])
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  manager uuid;
begin
  for manager in
    select m.user_id from core.memberships m
    where m.org_id = p_org and m.role in ('owner', 'admin') and not (m.user_id = any (coalesce(p_except, '{}')))
  loop
    perform private.notify(manager, p_org, 'equipe', p_message_key, p_source || ':' || manager::text, '{}'::jsonb, '/equipe');
  end loop;
end
$$;
