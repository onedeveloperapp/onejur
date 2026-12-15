-- Who configures the books takes the accountant out (FI-075), with the second factor (the guard): no package goes by
-- e-mail until another is registered. On the record.
drop function if exists api.fin_accountant_remove();
create or replace function api.fin_accountant_remove() returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('configure');
begin
  update fin.firm_settings
  set accountant_name = null, accountant_email = null, accountant_office = null, accountant_crc = null,
      accountant_by = auth.uid(), accountant_at = now(), updated_at = now()
  where org_id = firm and accountant_email is not null;
  if not found then
    raise exception 'no_accountant' using errcode = '22023';
  end if;
  perform private.record_audit('fin.accountant_removed', firm, 'firm', firm::text, '{}'::jsonb);
end
$$;
