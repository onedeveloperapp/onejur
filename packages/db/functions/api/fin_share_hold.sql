-- A sócio (who decides for the firm) decides a part held (FI-058), with the second factor: 'lowered' gives up what the
-- rule held (the fee kept at what it allows: the alvará's success fee still owed is settled at what was kept) and
-- passes the rest on; 'paid_whole' passes the whole part on, the fee held left owed by the client on the alvará's
-- success fee; 'resent' keeps it held while the authorization is asked again. A part passed on is owed by its day, or
-- in five days when its day has passed.
create or replace function api.fin_share_hold(p_share uuid, p_decision text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('view');
  s fin.shares;
  b fin.bills;
  v_today date := private.brasilia_today();
begin
  if not private.decides() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('lowered', 'paid_whole', 'resent') then
    raise exception 'decision' using errcode = '22023';
  end if;
  select * into s from fin.shares x where x.id = p_share and x.org_id = firm for update;
  if not found then
    raise exception 'share_not_found' using errcode = 'P0002';
  end if;
  if s.status <> 'held' then
    raise exception 'share_not_held' using errcode = '22023';
  end if;
  if p_decision = 'resent' then
    update fin.shares set hold_decision = 'resent', hold_decided_by = auth.uid(), hold_decided_at = now()
    where id = s.id;
  else
    update fin.shares
    set status = 'owed', payable_cents = payable_cents + held_cents, held_cents = 0, held = '[]'::jsonb,
        due_on = case when due_on is null or due_on < v_today then v_today + 5 else due_on end,
        hold_decision = p_decision, hold_decided_by = auth.uid(), hold_decided_at = now()
    where id = s.id;
    if p_decision = 'lowered' then
      select x.* into b from fin.bills x join fin.releases r on r.id = s.release_id
      where x.org_id = firm and x.origin_key = 'success:' || r.fact_id::text and x.status = 'open' for update of x;
      if found then
        if b.paid_cents > 0 then
          update fin.bills set cents = b.paid_cents, updated_at = now() where id = b.id;
          perform private.finance_bill_recompute(b.id);
        else
          update fin.bills set status = 'cancelled', closed_at = now(), closed_by = auth.uid(),
            closed_reason = 'O escritório abriu mão do honorário retido.', remind_next_at = null, updated_at = now()
          where id = b.id;
          perform private.finance_bill_attention(b.id);
        end if;
      end if;
    end if;
  end if;
  perform private.finance_share_lines(s.id);
  perform private.record_audit('fin.share_hold_decided', firm, 'share', s.id::text,
    jsonb_build_object('decision', p_decision));
  perform private.record_event('case', s.case_id::text, firm, 'case.money_hold_decided',
    jsonb_build_object('share', s.id, 'decision', p_decision));
end
$$;
