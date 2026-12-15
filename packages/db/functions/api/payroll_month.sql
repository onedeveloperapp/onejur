-- A month of the firm's payroll (parity TR-065, TR-066), for who reads the books (private.finance_reads: who decides for
-- the firm configures them always): the month, whether it was opened, its state, the reading OneJur was asked for and
-- where it stands, the report kept, who sent it and when its lines came, the day of pay, who closed it and the total;
-- how many lines, how many ask whose they are and how many miss a value (counted here, as the list below counts them);
-- whether who reads enters in the books (sends, changes and closes) and whether the books are open. One row for who
-- reads the books at aal2, none otherwise.
create or replace function api.payroll_month(p_month date)
returns table (
  month text,
  opened boolean,
  status text,
  reading_id uuid,
  reading_status text,
  reading_code text,
  file_id uuid,
  read_at timestamptz,
  read_by text,
  pay_on text,
  closed_at timestamptz,
  closed_by text,
  total_cents bigint,
  lines integer,
  kept integer,
  unmatched integer,
  missing_values integer,
  writes boolean,
  books_open boolean
)
language sql stable security definer set search_path = ''
as $$
  with me as (
    select private.firm() as firm, date_trunc('month', p_month)::date as first_day
    where auth.uid() is not null and private.aal_ok() and private.finance_reads() and p_month is not null
  )
  select me.first_day::text, m.id is not null, coalesce(m.status, 'open'), m.reading_id, r.status, r.code, m.file_id,
    m.read_at, (select p.display_name from core.profiles p where p.id = m.read_by), m.pay_on::text, m.closed_at,
    (select p.display_name from core.profiles p where p.id = m.closed_by), m.total_cents,
    (select count(*)::int from work.payroll_lines l where l.month_id = m.id),
    (select count(*)::int from work.payroll_lines l where l.month_id = m.id and l.set_aside_at is null),
    (select count(*)::int from work.payroll_lines l
     where l.month_id = m.id and l.set_aside_at is null and l.team_person_id is null),
    (select count(*)::int from work.payroll_lines l
     where l.month_id = m.id and l.set_aside_at is null
       and (l.gross_cents is null or l.charges_cents is null or l.benefits_cents is null or l.net_cents is null)),
    private.finance_level() in ('operate', 'configure'),
    exists (select 1 from fin.firm_settings s where s.org_id = me.firm and s.opened_on is not null)
  from me
  left join work.payroll_months m on m.org_id = me.firm and m.month = me.first_day
  left join ai.document_reads r on r.id = m.reading_id
$$;
