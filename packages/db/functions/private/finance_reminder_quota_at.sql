-- When a firm may send another reminder of payment under the daily ceiling of the notices to clients (FI-035): the
-- ceiling the process notices keep (notices.daily_max), counting both the process notices and the reminders that went
-- in the last 24 hours; now while there is room, else the moment the oldest of them leaves the 24 hours.
create or replace function private.finance_reminder_quota_at(p_org uuid) returns timestamptz
language sql stable security definer set search_path = ''
as $$
  select case when count(*) < coalesce(((select private.knobs()) -> 'notices' ->> 'daily_max')::int, 300) then now()
              else min(o.reserved_at) + interval '24 hours' end
  from (
    select s.reserved_at from ops.outbound_notices s
    where s.org_id = p_org and (s.kind like 'notice.%' or (s.kind = 'fin.bill_reminder' and s.channel = 'whatsapp'))
      and s.state in ('sending', 'sent', 'unconfirmed') and s.reserved_at > now() - interval '24 hours'
    order by s.reserved_at desc
    limit coalesce(((select private.knobs()) -> 'notices' ->> 'daily_max')::int, 300)
  ) o
$$;
