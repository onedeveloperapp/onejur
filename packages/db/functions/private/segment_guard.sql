-- The firm of who makes a change to the segments (parity MK-029, MK-030): a person at aal2, never in a support visit,
-- who decides for the firm or is its controladoria, once the firm accepted the marketing term in force. Raises what
-- the screen says otherwise.
create or replace function private.segment_guard() returns uuid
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
  if private.segment_manager() is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not (private.marketing_term(firm) ->> 'accepted')::boolean then
    raise exception 'term_missing' using errcode = '42501';
  end if;
  return firm;
end
$$;
