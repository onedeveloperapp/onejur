-- Who acts on the firm's publications and deadlines (parity TB-024, TB-037): a person of the firm at aal2 with one of
-- the functions named, never in a support visit. Raises the code a screen says; returns the firm.
create or replace function private.court_worker(p_functions core.firm_function[]) returns uuid
language plpgsql stable security definer set search_path = ''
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
  if private.firm_function() is null or not (private.firm_function() = any (p_functions)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return firm;
end
$$;
