-- The bills to pay of a month's payroll, written in the books when who enters in them closes it (parity TR-066, FI-085;
-- the line of the money: OneJur writes the bills and never pays them). Competence the month, the firm's category
-- "Salários e encargos" (the chart's despesa.pessoal), each by the cost centre of the person of the Time: the net of each
-- person on the day of pay; by cost centre, the charges with what the payroll withheld (the gross less the net) on
-- p_guides_on (the 20th of the month after, by the rule folha-v1, never before the day of pay), and the benefits on the
-- day of pay. The descriptions are the payroll's words, given by the command. Each bill once (origin_key
-- payroll:<month>:<what>:<line or centre>), by OneJur (by_one), with what waits of it opened as any bill's. Called only by
-- api.payroll_close, in its transaction, after its guard. Answers how many bills it wrote.
create or replace function private.finance_bills_from_payroll(
  p_org uuid,
  p_month uuid,
  p_pay_on date,
  p_guides_on date,
  p_words jsonb
) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m work.payroll_months;
  v_category uuid := private.finance_category(p_org, 'despesa.pessoal');
  r record;
  v_bill uuid;
  v_bills int := 0;
begin
  select * into m from work.payroll_months x where x.id = p_month and x.org_id = p_org;
  if m.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_category is null or exists (select 1 from fin.categories c where c.id = v_category and c.archived_at is not null) then
    raise exception 'no_category' using errcode = '22023';
  end if;
  for r in
    select l.id, t.name, t.cost_center_id, l.net_cents
    from work.payroll_lines l join work.team_people t on t.id = l.team_person_id
    where l.month_id = m.id and l.set_aside_at is null and l.net_cents > 0
    order by l.position, l.id
  loop
    insert into fin.bills (org_id, direction, counterparty, description, category_id, cost_center_id, cents, due_on,
                           competence_on, origin_key, source, by_one, created_by)
    values (p_org, 'pay', left(r.name, 120), left(p_words ->> 'net', 300), v_category, r.cost_center_id, r.net_cents,
            p_pay_on, m.month, 'payroll:' || m.id::text || ':net:' || r.id::text, 'payroll', true, auth.uid())
    on conflict (org_id, origin_key) where origin_key is not null do nothing
    returning id into v_bill;
    if v_bill is not null then
      perform private.finance_bill_attention(v_bill);
      v_bills := v_bills + 1;
    end if;
  end loop;
  for r in
    select t.cost_center_id,
           sum(l.charges_cents + greatest(l.gross_cents - l.net_cents, 0))::bigint as guides,
           sum(l.benefits_cents)::bigint as benefits
    from work.payroll_lines l join work.team_people t on t.id = l.team_person_id
    where l.month_id = m.id and l.set_aside_at is null
    group by t.cost_center_id
  loop
    if r.guides > 0 then
      insert into fin.bills (org_id, direction, description, category_id, cost_center_id, cents, due_on, competence_on,
                             origin_key, source, by_one, created_by)
      values (p_org, 'pay', left(p_words ->> 'charges', 300), v_category, r.cost_center_id, r.guides,
              greatest(p_guides_on, p_pay_on), m.month,
              'payroll:' || m.id::text || ':charges:' || coalesce(r.cost_center_id::text, 'none'), 'payroll', true,
              auth.uid())
      on conflict (org_id, origin_key) where origin_key is not null do nothing
      returning id into v_bill;
      if v_bill is not null then
        perform private.finance_bill_attention(v_bill);
        v_bills := v_bills + 1;
      end if;
    end if;
    if r.benefits > 0 then
      insert into fin.bills (org_id, direction, description, category_id, cost_center_id, cents, due_on, competence_on,
                             origin_key, source, by_one, created_by)
      values (p_org, 'pay', left(p_words ->> 'benefits', 300), v_category, r.cost_center_id, r.benefits, p_pay_on,
              m.month, 'payroll:' || m.id::text || ':benefits:' || coalesce(r.cost_center_id::text, 'none'), 'payroll',
              true, auth.uid())
      on conflict (org_id, origin_key) where origin_key is not null do nothing
      returning id into v_bill;
      if v_bill is not null then
        perform private.finance_bill_attention(v_bill);
        v_bills := v_bills + 1;
      end if;
    end if;
  end loop;
  return v_bills;
end
$$;
