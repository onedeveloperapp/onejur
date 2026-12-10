-- A command that changes what a firm's screens show through a table with no firm on its row (a person's name, their
-- registrations at the bar) moves the firm's mark of that topic itself, as the generated triggers do for the firm's
-- tables (private.mark_rows): a row in the log, the firm dirty, and NOTIFY only from the transaction that dirtied it.
create or replace function private.mark_firm(p_org uuid, p_topic text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_org is null then
    return;
  end if;
  insert into ops.mark_log (org_id, topic) values (p_org, p_topic);
  insert into ops.dirty_firms (org_id) values (p_org) on conflict (org_id) do nothing;
  if found then
    perform pg_notify('marcas', p_org::text);
  end if;
end
$$;
