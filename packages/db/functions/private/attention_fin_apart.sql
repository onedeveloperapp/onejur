-- The predicate of fin.dinheiro_a_separar (the hourly check of attention): each firm with a client's money in an
-- account of its own not set apart yet, with how many entries and how much.
create or replace function private.attention_fin_apart() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select e.org_id, 'firm', e.org_id::text, null::uuid, null::uuid, min(e.created_at), null::timestamptz,
         null::timestamptz, jsonb_build_object('count', count(*), 'cents', sum(e.cents)), null::core.firm_function[]
  from fin.entries e
  join fin.accounts a on a.id = e.account_id
  where e.kind = 'client_money' and e.cents > 0 and e.cancelled_at is null and e.apart_at is null
    and a.kind <> 'custody'
  group by e.org_id
$$;
