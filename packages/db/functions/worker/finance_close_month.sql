-- OneJur closes a firm's month on the 25th (fin.close_months; FI-072), as the rule decided (its version kept on the
-- closing): only while nobody closed or reopened it and its list is still green, checked again under the books' lock.
-- Said as OneJur's: on the record as the system's and counted as its work (fin.month_closed). Answers whether it closed.
create or replace function worker.finance_close_month(p_org uuid, p_month date, p_rule text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  first date := date_trunc('month', p_month)::date;
  check_now jsonb;
begin
  if p_rule is null or p_rule !~ '^[a-z-]+-v[0-9]+$' then
    raise exception 'rule' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('books:' || p_org::text, 0));
  if private.finance_opened_on(p_org) is null
     or exists (select 1 from fin.closings c where c.org_id = p_org and c.month = first) then
    return false;
  end if;
  check_now := private.finance_month_check(p_org, first);
  if (check_now ->> 'lines')::int > 0 or (check_now ->> 'accounts')::int > 0 or (check_now ->> 'apart')::int > 0 then
    return false;
  end if;
  insert into fin.closings (org_id, month, closed_at, closed_by, by_one, rule)
  values (p_org, first, now(), null, true, p_rule);
  perform private.record_audit('fin.month_closed', p_org, 'fin_month', to_char(first, 'YYYY-MM'),
    jsonb_build_object('month', to_char(first, 'YYYY-MM'), 'rule', p_rule));
  perform private.record_work('fin.month_closed', p_org, null, 'fin_month', to_char(first, 'YYYY-MM'));
  return true;
end
$$;
