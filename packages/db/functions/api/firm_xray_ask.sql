-- The person asks OneJur to read the DJEN of their registrations for the firm's setup (parity TB-035), where nothing
-- was read yet (a registration given before OneJur read on its own). Returns how many it asked.
create or replace function api.firm_xray_ask() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  return (select count(private.firm_xray_ask(firm, r.uf, r.number))::int
          from core.bar_registrations r where r.user_id = auth.uid());
end
$$;
