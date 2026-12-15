-- What the rule of the series (serie-v1, in the worker) decided for a firm, written in one transaction (FI-030): each
-- series it found, kept once by its way and key (a key made or stopped before is never made again), with its first bill
-- when one is owed; and the next bill of each active series that owes one, on its day, once (the bill's key is the
-- series and the day). Every bill is OneJur's, marked so, and what waits of it is written; what OneJur did is on its
-- ledger. Only shapes and the firm are checked here. Returns how many series and bills it wrote.
create or replace function worker.fin_series_write(p_org uuid, p_made jsonb, p_bills jsonb, p_rule text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  x jsonb;
  v_series uuid;
  v_bill uuid;
  v_due date;
  v_made int := 0;
  v_written int := 0;
  s fin.series;
begin
  if coalesce(p_rule, '') !~ '^serie-v[0-9]+$' then
    raise exception 'rule_invalid' using errcode = '22023';
  end if;
  if not exists (select 1 from fin.firm_settings f where f.org_id = p_org and f.opened_on is not null) then
    return jsonb_build_object('series', 0, 'bills', 0);
  end if;
  for x in select * from jsonb_array_elements(coalesce(p_made, '[]'::jsonb)) loop
    insert into fin.series (org_id, direction, match_key, counterparty, category_id, cents, day, rule)
    select p_org, x ->> 'direction', x ->> 'match_key', nullif(left(btrim(coalesce(x ->> 'counterparty', '')), 120), ''),
           (select c.id from fin.categories c where c.id = nullif(x ->> 'category_id', '')::uuid and c.org_id = p_org
              and c.kind in ('income', 'expense')),
           (x ->> 'cents')::bigint, (x ->> 'day')::int, p_rule
    on conflict (org_id, direction, match_key) do nothing
    returning id into v_series;
    if v_series is not null then
      v_made := v_made + 1;
      perform private.record_work('fin.series_made', p_org, null, 'fin_series', v_series::text);
      if x ->> 'first_due' ~ '^\d{4}-\d{2}-\d{2}$' then
        p_bills := coalesce(p_bills, '[]'::jsonb)
          || jsonb_build_array(jsonb_build_object('series_id', v_series, 'due_on', x ->> 'first_due'));
      end if;
    end if;
  end loop;
  for x in select * from jsonb_array_elements(coalesce(p_bills, '[]'::jsonb)) loop
    select * into s from fin.series y
    where y.id = nullif(x ->> 'series_id', '')::uuid and y.org_id = p_org and y.status = 'active' for update;
    v_due := case when x ->> 'due_on' ~ '^\d{4}-\d{2}-\d{2}$' then (x ->> 'due_on')::date end;
    if s.id is null or v_due is null or (s.last_due_on is not null and v_due <= s.last_due_on)
       or exists (select 1 from fin.bills b where b.series_id = s.id and b.status = 'open') then
      continue;
    end if;
    insert into fin.bills (org_id, direction, counterparty, category_id, cents, due_on, competence_on, series_id,
                           origin_key, source, by_one)
    values (p_org, s.direction, s.counterparty, s.category_id, s.cents, v_due, date_trunc('month', v_due)::date, s.id,
            'series:' || s.id::text || ':' || v_due::text, 'series', true)
    on conflict (org_id, origin_key) where origin_key is not null do nothing
    returning id into v_bill;
    update fin.series set last_due_on = v_due where id = s.id;
    if v_bill is not null then
      v_written := v_written + 1;
      perform private.finance_bill_attention(v_bill);
      perform private.record_work('fin.series_bill', p_org, null, 'fin_bill', v_bill::text);
    end if;
  end loop;
  if v_made + v_written > 0 then
    perform private.record_audit('fin.series_written', p_org, 'firm', p_org::text,
      jsonb_build_object('series', v_made, 'bills', v_written, 'rule', p_rule));
  end if;
  return jsonb_build_object('series', v_made, 'bills', v_written);
end
$$;
