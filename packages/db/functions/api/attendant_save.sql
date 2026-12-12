-- The name of the firm's virtual assistant, or none (parity AT-025): with a name, "Clara, assistente virtual do
-- escritório X"; without, "o assistente virtual do escritório X". It always says it is the assistant.
create or replace function api.attendant_save(p_name text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_name text := nullif(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'), '');
begin
  if not private.attendant_manager() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_name is not null and (char_length(v_name) not between 2 and 40 or v_name !~ '^[[:alpha:] .''-]+$') then
    raise exception 'attendant_name_invalid' using errcode = '22023';
  end if;
  insert into msg.settings (org_id, attendant_name, updated_by) values (firm, v_name, auth.uid())
  on conflict (org_id) do update set attendant_name = excluded.attendant_name, updated_by = auth.uid(), updated_at = now();
  perform private.record_audit('msg.attendant_named', firm, 'firm', firm::text, jsonb_build_object('named', v_name is not null));
  return v_name;
end
$$;
