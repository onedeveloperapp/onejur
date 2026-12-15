-- Who configures the books reopens a closed month with the reason, 3 to 300 letters, and the second factor (FI-072):
-- whoever closed it, a person or OneJur. The closing stays, marked reopened with who and why; OneJur never closes that
-- month again by itself, and a person may close it once more. On the record with the month, never the reason.
drop function if exists api.fin_month_reopen(date, text);
create or replace function api.fin_month_reopen(p_month date, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('configure');
  first date := date_trunc('month', p_month)::date;
  v_reason text := nullif(btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g')), '');
begin
  if v_reason is null or char_length(v_reason) not between 3 and 300 then
    raise exception 'reason' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('books:' || firm::text, 0));
  update fin.closings set reopened_at = now(), reopened_by = auth.uid(), reopen_reason = v_reason
  where org_id = firm and month = first and reopened_at is null;
  if not found then
    raise exception 'not_closed' using errcode = '22023';
  end if;
  perform private.record_audit('fin.month_reopened', firm, 'fin_month', to_char(first, 'YYYY-MM'),
    jsonb_build_object('month', to_char(first, 'YYYY-MM')));
end
$$;
