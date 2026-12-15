-- Who enters in the books records that a client's part was passed on (FI-057), on the day it was paid at the bank:
-- OneJur records what the firm paid and never passes anything on (the line of the money). The part owes its statement
-- of account (FI-063), issued as the firm lets OneJur; nothing waits of it any more. With the second factor.
create or replace function api.fin_share_paid(p_share uuid, p_paid_on date) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  s fin.shares;
begin
  select * into s from fin.shares x where x.id = p_share and x.org_id = firm for update;
  if not found then
    raise exception 'share_not_found' using errcode = 'P0002';
  end if;
  if s.status <> 'owed' then
    raise exception 'share_not_owed' using errcode = '22023';
  end if;
  if p_paid_on is null or p_paid_on > private.brasilia_today()
     or p_paid_on < (select r.received_on from fin.releases r where r.id = s.release_id) then
    raise exception 'paid_on' using errcode = '22023';
  end if;
  update fin.shares set status = 'paid', paid_on = p_paid_on, paid_by = auth.uid(), paid_by_one = false
  where id = s.id;
  perform private.finance_share_lines(s.id);
  perform private.finance_share_statement(s.id);
  perform private.record_audit('fin.share_paid', firm, 'share', s.id::text, jsonb_build_object('cents', s.payable_cents));
  perform private.record_event('case', s.case_id::text, firm, 'case.money_transferred',
    jsonb_build_object('share', s.id, 'by_one', false));
end
$$;
