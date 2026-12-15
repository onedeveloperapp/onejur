-- The predicate of fin.repasse (the hourly check of attention): each part owed to a client, due by its day and late
-- the day after.
create or replace function private.attention_fin_transfer() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select s.org_id, 'share', s.id::text, s.case_id, null::uuid, null::timestamptz,
         (s.due_on::timestamp at time zone 'America/Sao_Paulo'),
         ((s.due_on + 1)::timestamp at time zone 'America/Sao_Paulo'),
         jsonb_build_object('cents', s.payable_cents), null::core.firm_function[]
  from fin.shares s
  where s.status = 'owed'
$$;
