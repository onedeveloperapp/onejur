-- Who enters in the books says a client's money that came into an account of the firm's own was set apart, or undoes
-- it (FI-011). Money in a custody account is apart by being there. On the record.
create or replace function api.fin_money_apart(p_id uuid, p_apart boolean) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  e fin.entries;
begin
  select * into e from fin.entries x where x.id = p_id and x.org_id = firm for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if e.kind <> 'client_money' or e.cents <= 0 or e.cancelled_at is not null then
    raise exception 'not_client_money' using errcode = '22023';
  end if;
  if exists (select 1 from fin.accounts a where a.id = e.account_id and a.kind = 'custody') then
    raise exception 'in_custody' using errcode = '22023';
  end if;
  update fin.entries
  set apart_at = case when p_apart then coalesce(apart_at, now()) end,
      apart_by = case when p_apart then coalesce(apart_by, auth.uid()) end
  where id = e.id;
  perform private.finance_apart_sync(firm);
  perform private.record_audit('fin.money_apart_set', firm, 'fin_entry', e.id::text,
    jsonb_build_object('apart', p_apart));
end
$$;
