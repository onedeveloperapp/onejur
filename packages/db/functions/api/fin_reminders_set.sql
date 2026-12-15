-- Who manages the firm account turns the reminders of payment on or off (FI-035, FI-040; the owner's decision of
-- 2026-12-03): with the second factor, never in a support visit, with the books open. On, every open bill to receive is
-- looked at by the rule (its instant now); off, none waits for a reminder, and each overdue bill becomes a person's to
-- charge or inform. What waits of each bill to receive is written again. On the record.
create or replace function api.fin_reminders_set(p_on boolean) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_bill uuid;
begin
  if auth.uid() is null or firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  if coalesce(private.firm_role()::text, '') not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_on is null then
    raise exception 'fields' using errcode = '22023';
  end if;
  update fin.firm_settings
  set reminders_on = p_on, reminders_by = auth.uid(), reminders_at = now(), updated_at = now()
  where org_id = firm and opened_on is not null and reminders_on is distinct from p_on;
  if not found then
    if not exists (select 1 from fin.firm_settings s where s.org_id = firm and s.opened_on is not null) then
      raise exception 'books_closed' using errcode = '42501';
    end if;
    return p_on;
  end if;
  update fin.bills
  set remind_next_at = case when p_on then now() end
  where org_id = firm and direction = 'receive' and status = 'open' and cents > paid_cents and remind_off_at is null;
  for v_bill in
    select b.id from fin.bills b where b.org_id = firm and b.direction = 'receive' and b.status = 'open'
  loop
    perform private.finance_bill_attention(v_bill);
  end loop;
  perform private.record_audit('fin.reminders_set', firm, 'firm', firm::text, jsonb_build_object('on', p_on));
  return p_on;
end
$$;
