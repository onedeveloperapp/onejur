-- Who configures the books registers the firm's accountant (FI-075), with the second factor (the guard): the name and
-- the e-mail, the accounting office and the CRC optional. The package of a month goes only to this address. On the
-- record, never the accountant's data.
drop function if exists api.fin_accountant_save(jsonb);
create or replace function api.fin_accountant_save(p_fields jsonb) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('configure');
  v_name text := nullif(btrim(regexp_replace(coalesce(p_fields ->> 'name', ''), '\s+', ' ', 'g')), '');
  v_email text := lower(nullif(btrim(coalesce(p_fields ->> 'email', '')), ''));
  v_office text := nullif(btrim(regexp_replace(coalesce(p_fields ->> 'office', ''), '\s+', ' ', 'g')), '');
  v_crc text := upper(nullif(regexp_replace(coalesce(p_fields ->> 'crc', ''), '\s+', '', 'g'), ''));
begin
  if v_name is null or char_length(v_name) not between 2 and 120 then
    raise exception 'accountant_name' using errcode = '22023';
  end if;
  if v_email is null or char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'accountant_email' using errcode = '22023';
  end if;
  if v_office is not null and char_length(v_office) not between 2 and 120 then
    raise exception 'accountant_office' using errcode = '22023';
  end if;
  if v_crc is not null and v_crc !~ '^[A-Z]{2}-?[0-9]{3,8}(/[A-Z0-9]{1,3})?$' then
    raise exception 'accountant_crc' using errcode = '22023';
  end if;
  update fin.firm_settings
  set accountant_name = v_name, accountant_email = v_email, accountant_office = v_office, accountant_crc = v_crc,
      accountant_by = auth.uid(), accountant_at = now(), updated_at = now()
  where org_id = firm;
  perform private.record_audit('fin.accountant_saved', firm, 'firm', firm::text, '{}'::jsonb);
end
$$;
