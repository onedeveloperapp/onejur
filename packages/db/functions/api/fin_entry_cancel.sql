-- Who enters in the books cancels an entry with the reason, 3 to 300 letters (FI-009): nothing of the books is
-- deleted. A transfer is cancelled with both its legs; what the entry caused is undone with it in the same transaction
-- (private.finance_entry_cancelled: the bill it paid reopens, its receipt is voided, the client's money a line read is
-- undone). A closed month refuses a person (FI-072). On the record, and the accounts' state written again.
create or replace function api.fin_entry_cancel(p_id uuid, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  v_reason text := nullif(btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g')), '');
  e fin.entries;
  leg record;
begin
  if v_reason is null or char_length(v_reason) not between 3 and 300 then
    raise exception 'reason' using errcode = '22023';
  end if;
  select * into e from fin.entries x where x.id = p_id and x.org_id = firm for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if e.cancelled_at is not null then
    raise exception 'already_cancelled' using errcode = '22023';
  end if;
  if private.finance_month_closed(firm, e.occurred_on) or private.finance_month_closed(firm, e.competence_on) then
    raise exception 'month_closed' using errcode = '22023';
  end if;
  for leg in
    select x.id, x.account_id from fin.entries x
    where x.org_id = firm and x.cancelled_at is null
      and (x.id = e.id or (e.transfer_id is not null and x.transfer_id = e.transfer_id))
    order by x.id
    for update
  loop
    update fin.entries set cancelled_at = now(), cancelled_by = auth.uid(), cancelled_reason = v_reason
    where id = leg.id;
    perform private.finance_entry_cancelled(leg.id);
    perform private.finance_account_refresh(leg.account_id);
  end loop;
  if e.kind = 'client_money' then
    perform private.finance_apart_sync(firm);
  end if;
  perform private.record_audit('fin.entry_cancelled', firm, 'fin_entry', e.id::text,
    jsonb_build_object('kind', e.kind, 'transfer', e.transfer_id is not null));
end
$$;
