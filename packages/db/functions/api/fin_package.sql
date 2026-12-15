-- The accountant's package of a month for the download (FI-074), to who reads the books: the firm's name and what the
-- package carries (private.finance_package_data), which the person's browser writes as a workbook. No client's name in
-- it. Null with the books closed or below the level that reads them.
drop function if exists api.fin_package(date);
create or replace function api.fin_package(p_month date) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
begin
  if firm is null or p_month is null or not private.aal_ok() or not private.finance_reads()
     or private.finance_opened_on(firm) is null then
    return null;
  end if;
  return private.finance_package_data(firm, p_month)
    || jsonb_build_object('firm', (select f.name from core.firms f where f.id = firm));
end
$$;
