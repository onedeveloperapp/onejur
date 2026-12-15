-- The predicate of fin.extrato_atrasado (the hourly check of attention; FI-078): each account of open books that takes
-- a bank's statement (a bank, a card, a receiving or a custody account; never the cash) whose last statement ends,
-- or with none whose books or account began, more than finance.statement_late_days ago, with how many days.
create or replace function private.attention_fin_statement_late() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  with knobs as (
    select greatest(coalesce(((select private.knobs()) -> 'finance' ->> 'statement_late_days')::int, 10), 1) as late
  ),
  since as (
    select a.org_id, a.id,
           greatest(coalesce(st.last_statement_on, f.opened_on), f.opened_on,
                    (a.created_at at time zone 'America/Sao_Paulo')::date) as day
    from fin.accounts a
    join fin.firm_settings f on f.org_id = a.org_id and f.opened_on is not null
    left join fin.account_state st on st.account_id = a.id
    where a.archived_at is null and a.kind <> 'cash'
  )
  select s.org_id, 'account', s.id::text, null::uuid, null::uuid, null::timestamptz, null::timestamptz,
         null::timestamptz, jsonb_build_object('days', private.brasilia_today() - s.day), null::core.firm_function[]
  from since s, knobs k
  where s.day < private.brasilia_today() - k.late
$$;
