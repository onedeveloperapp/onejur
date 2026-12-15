-- The predicate of fin.conta_a_pagar (the hourly check of attention): each bill that private.finance_bill_waits says
-- waits so, in a firm with its books open, with what is still owed of it and its due day.
create or replace function private.attention_fin_conta_a_pagar() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select b.org_id, 'fin_bill', b.id::text, null::uuid, null::uuid,
         private.brasilia_start(
           b.due_on - coalesce(((select private.knobs()) -> 'finance_bills' ->> 'soon_days')::int, 7)),
         private.brasilia_start(b.due_on), null::timestamptz,
         jsonb_build_object('cents', b.cents - b.paid_cents), null::core.firm_function[]
  from fin.bills b
  join fin.firm_settings s on s.org_id = b.org_id and s.opened_on is not null
  left join ops.outbound_notices r on r.kind = 'fin.bill_reminder' and r.subject_type = 'fin_bill'
    and r.subject_id = b.id::text and r.occurrence = 'after'
  where b.status = 'open'
    and 'fin.conta_a_pagar' = any (private.finance_bill_waits(b.direction, b.status, b.cents - b.paid_cents,
                                                         b.remind_off_at is not null, s.reminders_on, r.state))
$$;
