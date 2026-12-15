-- Who enters in the books closes a month's payroll (parity TR-066; the person decides to close, the owner, 2026-11-03):
-- only when every line is the Time's or set aside, every value is there and a line at least is kept, with the books
-- open. The day of pay and the day of the charges come from the rule folha-v1 in the backend (the fifth working day of
-- the month after, proposed and changed by the person; the 20th of the month after) and are checked here only in their
-- shape. The bills to pay of the month are written by the books (private.finance_bills_from_payroll, the descriptions
-- the command's words); the month closed does not change, and what waited of it ends. On the trail with the counts and
-- the rule's version; the bills counted as OneJur's work a person approved. Answers the bills and the total.
create or replace function api.payroll_close(
  p_month date,
  p_pay_on date,
  p_guides_on date,
  p_words jsonb,
  p_rule text
)
returns table (bills integer, total_cents bigint)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  v_first date := date_trunc('month', p_month)::date;
  m work.payroll_months;
  v_bills int;
  v_total bigint;
begin
  if p_rule is null or p_rule !~ '^folha-v[0-9]+$' then
    raise exception 'rule' using errcode = '22023';
  end if;
  if p_words is null or jsonb_typeof(p_words) <> 'object'
     or exists (select 1 from unnest(array['net', 'charges', 'benefits']) k
                where char_length(btrim(coalesce(p_words ->> k, ''))) not between 3 and 300) then
    raise exception 'words' using errcode = '22023';
  end if;
  select * into m from work.payroll_months x where x.org_id = firm and x.month = v_first for update;
  if m.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if m.status = 'closed' then
    raise exception 'month_closed' using errcode = '22023';
  end if;
  if p_pay_on is null or p_pay_on < v_first or p_pay_on > (v_first + interval '2 months')::date then
    raise exception 'pay_on' using errcode = '22023';
  end if;
  if p_guides_on is null or p_guides_on <= v_first or p_guides_on > (v_first + interval '3 months')::date then
    raise exception 'guides_on' using errcode = '22023';
  end if;
  if exists (select 1 from work.payroll_lines l
             where l.month_id = m.id and l.set_aside_at is null and l.team_person_id is null) then
    raise exception 'unmatched' using errcode = '22023';
  end if;
  if exists (select 1 from work.payroll_lines l
             where l.month_id = m.id and l.set_aside_at is null
               and (l.gross_cents is null or l.charges_cents is null or l.benefits_cents is null
                    or l.net_cents is null)) then
    raise exception 'values_missing' using errcode = '22023';
  end if;
  if not exists (select 1 from work.payroll_lines l where l.month_id = m.id and l.set_aside_at is null) then
    raise exception 'empty' using errcode = '22023';
  end if;
  v_bills := private.finance_bills_from_payroll(firm, m.id, p_pay_on, p_guides_on, p_words);
  select coalesce(sum(l.gross_cents + l.charges_cents + l.benefits_cents), 0)::bigint into v_total
  from work.payroll_lines l where l.month_id = m.id and l.set_aside_at is null;
  update work.payroll_months
  set status = 'closed', closed_at = now(), closed_by = auth.uid(), pay_on = p_pay_on, total_cents = v_total,
      updated_at = now()
  where id = m.id;
  perform private.payroll_attention(m.id);
  perform private.record_audit('work.payroll_closed', firm, 'payroll_month', m.id::text,
    jsonb_build_object('bills', v_bills, 'total_cents', v_total, 'rule', p_rule));
  if v_bills > 0 then
    perform private.record_work('work.payroll_bills', firm, null, 'payroll_month', m.id::text, true);
  end if;
  return query select v_bills, v_total;
end
$$;
