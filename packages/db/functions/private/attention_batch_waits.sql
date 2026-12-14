-- A batch on the court's screen waits for its lawyer (parity TB-092, TB-097): the court's code OneJur's browser asked,
-- or their word on a court's summary held while OneJur learns the system.
create or replace function private.attention_batch_waits() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select b.org_id, 'batch', b.id::text, null::uuid, b.user_id,
         coalesce(b.asked_at, b.claimed_at) + case when b.waiting_for = 'code' then interval '5 minutes'
                                                    else interval '30 minutes' end,
         null::timestamptz, null::timestamptz,
         jsonb_build_object('waiting_for', b.waiting_for, 'code_kind', b.code_kind), null::core.firm_function[]
  from filing.batches b
  where b.status = 'waiting' and b.waiting_for is not null
$$;
