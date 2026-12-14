-- The Agenda's days on screen (parity TR-040, TR-042, TR-046), one read of the range the calendar shows (at most 62
-- days: a month's grid of six weeks), of the caller's firm. Everyone of the firm reads everyone's (D45). Null for
-- someone of no firm, or before the second factor.
create or replace function api.agenda_range(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    return null;
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then
    raise exception 'invalid_range' using errcode = '22023';
  end if;
  return private.agenda_items(firm, p_from, p_to, true) || jsonb_build_object('from', p_from, 'to', p_to);
end
$$;
