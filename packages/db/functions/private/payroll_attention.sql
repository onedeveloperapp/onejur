-- What waits of a month of the payroll (parity TR-025, TR-073): a month that ended and is still open, with lines, waits
-- for who enters in the books, from the first day of the month after (kind work.payroll_open, needs books_operate);
-- closed, or with no line, nothing waits. Run by every command and by the reading that changes a month.
create or replace function private.payroll_attention(p_month uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m work.payroll_months;
begin
  select * into m from work.payroll_months x where x.id = p_month;
  if m.id is null then
    return;
  end if;
  if m.status = 'open' and exists (select 1 from work.payroll_lines l where l.month_id = m.id) then
    perform private.attention_open('work.payroll_open', m.org_id, 'payroll_month', m.id::text, null, null, null, null,
      private.brasilia_start((m.month + interval '1 month')::date),
      jsonb_build_object('month', to_char(m.month, 'MM/YYYY')));
  else
    perform private.attention_close('work.payroll_open', m.org_id, 'payroll_month', m.id::text);
  end if;
end
$$;
