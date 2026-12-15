-- The invoices of a month (FI-073), to who reads the books: each fee received in the month (the firm's part, an income
-- of the categories of fees, never a client's money), with who it came from, the case, and the invoice the firm issued
-- for it once recorded (its number, day, value, taker, code and whether its file is kept). OneJur issues no invoice.
-- Null with the books closed or below the level that reads them.
drop function if exists api.fin_invoices(date);
create or replace function api.fin_invoices(p_month date) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  first date := date_trunc('month', p_month)::date;
begin
  if firm is null or p_month is null or not private.aal_ok() or not private.finance_reads()
     or private.finance_opened_on(firm) is null then
    return null;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
        'entry_id', e.id, 'cents', e.cents, 'occurred_on', e.occurred_on, 'competence', e.competence_on,
        'counterparty', e.counterparty, 'category', c.name, 'case_id', e.case_id, 'case_number', k.number,
        'invoice', case when i.id is null then null else jsonb_build_object(
          'number', i.number, 'issued_on', i.issued_on, 'cents', i.cents, 'taker', i.taker,
          'code', i.verification_code, 'file_id', i.file_id) end)
      order by e.occurred_on, e.id)
    from fin.entries e
    join fin.categories c on c.id = e.category_id
    left join cases.cases k on k.id = e.case_id
    left join fin.invoices i on i.entry_id = e.id
    where e.org_id = firm and e.cancelled_at is null and e.kind = 'income'
      and c.code in ('receita.contratuais', 'receita.exito', 'receita.sucumbencia')
      and e.occurred_on between first and (first + interval '1 month - 1 day')::date), '[]'::jsonb);
end
$$;
