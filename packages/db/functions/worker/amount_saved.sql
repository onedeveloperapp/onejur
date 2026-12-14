-- What a judgment is worth now and the next step against its deposit (parity TB-067): kept as OneJur's work; a deposit
-- short of what is owed, or no payment once the term ran, waits for the lawsuit's lawyer. OneJur never moves money.
create or replace function worker.amount_saved(p_lawsuit uuid, p_result jsonb) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  l lawsuits.lawsuits;
  v_step text := p_result ->> 'step';
begin
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit;
  if not found or p_result is null then
    return 'not_due';
  end if;
  insert into lawsuits.amounts (lawsuit_id, org_id, case_id, principal_cents, correction_from, interest_from, until,
    corrected_cents, interest_cents, total_cents, deposited_cents, short_cents, fine_cents, step, missing, rule,
    computed_at)
  values (l.id, l.org_id, l.case_id, (p_result ->> 'principal')::bigint, (p_result ->> 'correctionFrom')::date,
    (p_result ->> 'interestFrom')::date, (p_result ->> 'until')::date, (p_result ->> 'corrected')::bigint,
    (p_result ->> 'interest')::bigint, (p_result ->> 'total')::bigint, (p_result ->> 'deposited')::bigint,
    (p_result ->> 'short')::bigint, (p_result ->> 'fine')::bigint, v_step,
    coalesce((select array_agg(m) from jsonb_array_elements_text(p_result -> 'missing') m), '{}'), p_result ->> 'rule',
    now())
  on conflict (lawsuit_id) do update set principal_cents = excluded.principal_cents,
    correction_from = excluded.correction_from, interest_from = excluded.interest_from, until = excluded.until,
    corrected_cents = excluded.corrected_cents, interest_cents = excluded.interest_cents,
    total_cents = excluded.total_cents, deposited_cents = excluded.deposited_cents, short_cents = excluded.short_cents,
    fine_cents = excluded.fine_cents, step = excluded.step, missing = excluded.missing, rule = excluded.rule,
    computed_at = now();
  if v_step in ('complementacao', 'cumprimento', 'levantamento') then
    perform private.attention_open('lawsuits.amount_step', l.org_id, 'lawsuit', l.id::text, l.case_id,
      (select w.user_id from lawsuits.lawyers w where w.lawsuit_id = l.id order by w.position limit 1), null, null, null,
      jsonb_build_object('step', v_step));
  else
    perform private.attention_close('lawsuits.amount_step', l.org_id, 'lawsuit', l.id::text);
  end if;
  perform private.record_work('lawsuits.amount_due', l.org_id, l.case_id, 'lawsuit', l.id::text);
  return v_step;
end
$$;
