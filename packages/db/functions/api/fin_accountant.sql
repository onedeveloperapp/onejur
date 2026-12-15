-- The firm's accountant (FI-075), to who reads the books: the name, the e-mail, the office and the CRC, and when and by
-- whom they were said. Null with none, with the books closed or below the level that reads them.
drop function if exists api.fin_accountant();
create or replace function api.fin_accountant() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when s.accountant_email is null then null else jsonb_build_object(
    'name', s.accountant_name, 'email', s.accountant_email, 'office', s.accountant_office, 'crc', s.accountant_crc,
    'at', s.accountant_at, 'by', (select p.display_name from core.profiles p where p.id = s.accountant_by)) end
  from fin.firm_settings s
  where s.org_id = private.firm() and s.opened_on is not null and private.aal_ok() and private.finance_reads()
$$;
