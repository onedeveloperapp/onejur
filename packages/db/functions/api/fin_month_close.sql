-- Who configures the books closes a month (FI-072), with the second factor (the guard): a month that already ended,
-- whose books were open on its last day, not closed now, with its list green (private.finance_month_check: the rule
-- fechamento-do-mes-v1 decided it before in the app, and the database holds it again under the books' lock). A month
-- a person reopened may be closed again, and the closing becomes the person's. A month closed refuses a person's entry
-- and cancellation (the trigger fin.entries_closed_month). On the record with the month.
drop function if exists api.fin_month_close(date);
create or replace function api.fin_month_close(p_month date) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('configure');
  first date := date_trunc('month', p_month)::date;
  check_now jsonb;
begin
  if p_month is null or first >= date_trunc('month', private.brasilia_today())::date then
    raise exception 'month_open' using errcode = '22023';
  end if;
  if private.finance_opened_on(firm) > (first + interval '1 month - 1 day')::date then
    raise exception 'before_books' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('books:' || firm::text, 0));
  if private.finance_month_closed(firm, first) then
    raise exception 'already_closed' using errcode = '22023';
  end if;
  check_now := private.finance_month_check(firm, first);
  if (check_now ->> 'lines')::int > 0 or (check_now ->> 'accounts')::int > 0 or (check_now ->> 'apart')::int > 0 then
    raise exception 'not_green' using errcode = '22023';
  end if;
  insert into fin.closings (org_id, month, closed_at, closed_by, by_one, rule)
  values (firm, first, now(), auth.uid(), false, null)
  on conflict (org_id, month) do update
  set closed_at = now(), closed_by = auth.uid(), by_one = false, rule = null, reopened_at = null, reopened_by = null,
      reopen_reason = null;
  perform private.record_audit('fin.month_closed', firm, 'fin_month', to_char(first, 'YYYY-MM'),
    jsonb_build_object('month', to_char(first, 'YYYY-MM')));
end
$$;
