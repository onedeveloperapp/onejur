-- Who enters in the books sends the package of a month to the firm's accountant (FI-075), after confirming where it
-- goes and what it carries: only to the address the firm registered, at most finance_reports.package_daily a day of
-- Brasília per firm, a month from the books' first one to this one. The send is reserved as a notice of the e-mail
-- (ops.outbound_notices: the month and who sent it, never the file) and the worker writes the workbook, sends it with
-- the firm's name and the reply going to who sent it, and keeps no copy (fin.accountant_package). On the record with
-- the month, never the file. Answers the notice and the address.
drop function if exists api.fin_package_send(date);
create or replace function api.fin_package_send(p_month date) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  first date := date_trunc('month', p_month)::date;
  per_day int := greatest(coalesce(((select private.knobs()) -> 'finance_reports' ->> 'package_daily')::int, 10), 1);
  v_email text;
  v_id bigint;
begin
  if p_month is null or first > date_trunc('month', private.brasilia_today())::date
     or first < date_trunc('month', private.finance_opened_on(firm))::date then
    raise exception 'month' using errcode = '22023';
  end if;
  select s.accountant_email into v_email from fin.firm_settings s where s.org_id = firm;
  if v_email is null then
    raise exception 'no_accountant' using errcode = '22023';
  end if;
  if (select count(*) from ops.outbound_notices n
      where n.org_id = firm and n.kind = 'fin.accountant_package'
        and n.reserved_at >= private.brasilia_start(private.brasilia_today())) >= per_day then
    raise exception 'daily_limit' using errcode = '54000', detail = per_day::text;
  end if;
  v_id := private.notice_reserve('fin.accountant_package', firm, 'email', 'fin_month', to_char(first, 'YYYY-MM'),
    v_email, (extract(epoch from clock_timestamp()) * 1000)::bigint::text,
    jsonb_build_object('month', to_char(first, 'YYYY-MM'), 'sender', auth.uid()));
  perform private.enqueue('fin.accountant_package', v_id::text, firm, '{}'::jsonb, now());
  perform private.record_audit('fin.package_sent', firm, 'fin_month', to_char(first, 'YYYY-MM'),
    jsonb_build_object('month', to_char(first, 'YYYY-MM')));
  return jsonb_build_object('notice', v_id, 'email', v_email);
end
$$;
