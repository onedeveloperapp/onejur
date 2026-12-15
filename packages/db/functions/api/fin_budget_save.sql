-- Who configures the books says what each category of income and expense should give in a month (FI-070), for that
-- month and as many after it as asked (1 to 12): the rows replace those months' budgets, a category once per month (two
-- rows of one category add up); none empties them. Categories of the firm, of income, expense or a partner's out (the
-- pro-labore), not archived; a month from the books' first one to a year ahead. With the second factor (the guard); on
-- the record with the month, how many months and how many categories, never a value. Answers how many categories each
-- month holds.
drop function if exists api.fin_budget_save(date, jsonb, int);
create or replace function api.fin_budget_save(p_month date, p_rows jsonb, p_months int) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('configure');
  first date := date_trunc('month', p_month)::date;
  today date := private.brasilia_today();
  r jsonb;
  turn int;
  saved int := 0;
begin
  if p_month is null or first < date_trunc('month', private.finance_opened_on(firm))::date
     or first > (date_trunc('month', today) + interval '12 months')::date then
    raise exception 'month' using errcode = '22023';
  end if;
  if coalesce(p_months, 0) not between 1 and 12 then
    raise exception 'months' using errcode = '22023';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 200 then
    raise exception 'rows' using errcode = '22023';
  end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'cents', '') !~ '^[0-9]{1,12}$' or (r ->> 'cents')::bigint <= 0
       or (r ->> 'cents')::bigint >= 1000000000000
       or coalesce(r ->> 'category_id', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or not exists (select 1 from fin.categories c
                      where c.id = (r ->> 'category_id')::uuid and c.org_id = firm and c.archived_at is null
                        and c.kind in ('income', 'expense', 'partner_out')) then
      raise exception 'rows' using errcode = '22023';
    end if;
  end loop;
  for turn in 0 .. p_months - 1 loop
    delete from fin.budgets b where b.org_id = firm and b.month = (first + make_interval(months => turn))::date;
    insert into fin.budgets (org_id, month, category_id, cents, updated_by)
    select firm, (first + make_interval(months => turn))::date, (x.value ->> 'category_id')::uuid,
           least(sum((x.value ->> 'cents')::bigint), 999999999999), auth.uid()
    from jsonb_array_elements(p_rows) x
    group by (x.value ->> 'category_id')::uuid;
    get diagnostics saved = row_count;
  end loop;
  perform private.record_audit('fin.budget_saved', firm, 'firm', firm::text,
    jsonb_build_object('month', first, 'months', p_months, 'categories', saved));
  return saved;
end
$$;
