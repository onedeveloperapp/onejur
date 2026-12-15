-- The predicate of fin.recibo_espera (the hourly check of attention): each receipt held for a person ("Emitir") or
-- failed after its tries, with why and its value.
create or replace function private.attention_fin_receipt_wait() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select x.org_id, 'client_paper', x.id::text, x.case_id, null::uuid, null::timestamptz, null::timestamptz,
         null::timestamptz,
         jsonb_build_object('why', case when x.status = 'failed' then 'failed' else 'held' end, 'cents', x.cents),
         null::core.firm_function[]
  from fin.client_papers x
  where x.kind = 'recibo' and (x.status = 'failed' or (x.status = 'owed' and x.requested_at is null))
$$;
