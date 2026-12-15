-- What the reminders of a bill need now (fin.bill_reminder; FI-035): Brasília's day, whether the firm's reminders are on
-- (with its books open), the bill as the rule reads it (cobranca-v1), the steps kept of it, the firm's name and how its
-- client pays it (the Pix and the link the firm already uses, or the bill's own link), and the client the bill reminds
-- (the person chosen for it, else its case's), with their first name. Null when the bill no longer exists.
create or replace function worker.bill_reminder_target(p_bill uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', b.org_id,
    'today', private.brasilia_today(),
    'on', coalesce(s.reminders_on and s.opened_on is not null, false),
    'bill', jsonb_build_object(
      'direction', b.direction, 'status', b.status, 'due_on', b.due_on, 'rest_cents', b.cents - b.paid_cents,
      'off', b.remind_off_at is not null, 'description', b.description, 'series_index', b.series_index,
      'series_total', b.series_total, 'pay_link', b.pay_link),
    'steps', coalesce((
      select jsonb_agg(jsonb_build_object('step', r.occurrence, 'state', r.state, 'reason', r.reason,
                                          'at', r.reserved_at) order by r.reserved_at)
      from ops.outbound_notices r
      where r.kind = 'fin.bill_reminder' and r.subject_type = 'fin_bill' and r.subject_id = b.id::text), '[]'::jsonb),
    'firm', (select f.name from core.firms f where f.id = b.org_id),
    'pay', jsonb_build_object('pix_kind', s.pix_kind, 'pix_key', s.pix_key, 'beneficiary', s.beneficiary,
                              'link', s.pay_link),
    'client', (select jsonb_build_object('person_id', p.id, 'first_name', split_part(btrim(p.full_name), ' ', 1))
               from core.people p
               where p.id = (private.finance_bill_client(b.id)).person_id and p.org_id = b.org_id))
  from fin.bills b
  left join fin.firm_settings s on s.org_id = b.org_id
  where b.id = p_bill
$$;
