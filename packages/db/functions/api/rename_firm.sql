-- Who manages the firm account changes its name (parity ID-021), 2 to 120 characters, on the record. The firm's
-- configuration mark moves by the table's own trigger, so the frame shows the new name. Returns changed or unchanged.
create or replace function api.rename_firm(p_name text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  mine core.firm_role := private.firm_role();
  clean text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  before text;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if mine is null or mine not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if char_length(clean) not between 2 and 120 then
    raise exception 'firm_name_invalid' using errcode = '22023';
  end if;
  select f.name into before from core.firms f where f.id = firm for update;
  if before = clean then
    return 'unchanged';
  end if;
  update core.firms set name = clean where id = firm;
  perform private.record_audit('core.firm_renamed', firm, 'firm', firm::text, '{}'::jsonb);
  return 'changed';
end
$$;
