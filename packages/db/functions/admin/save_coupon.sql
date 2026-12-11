-- The operator writes a coupon (D6; parity ID-056): its code (capitals, digits, _ and -; never changed once made), a
-- percent (1 to 99) or an amount in cents off, the plans it names (none: every plan), the charges it holds for (none:
-- every one), the most uses (none: no limit), the day it ends (none: no end), whether it is switched on, and the note of
-- why. A subscription that already took it keeps what it took. Returns created, saved or unchanged.
create or replace function admin.save_coupon(
  p_code text,
  p_percent integer,
  p_amount integer,
  p_plans text[],
  p_charges integer,
  p_max_uses integer,
  p_valid_until timestamptz,
  p_active boolean,
  p_note text
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_note text := btrim(coalesce(p_note, ''));
  v_plans text[] := case when cardinality(p_plans) > 0 then (select array_agg(distinct x order by x) from unnest(p_plans) x)
                    end;
  old billing.coupons;
  outcome text;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if p_active is null then
    raise exception 'invalid' using errcode = '22023';
  end if;
  if v_code !~ '^[A-Z0-9][A-Z0-9_-]{2,39}$' then
    raise exception 'code_invalid' using errcode = '22023';
  end if;
  if (p_percent is null) = (p_amount is null) or (p_percent is not null and p_percent not between 1 and 99)
     or (p_amount is not null and p_amount <= 0) then
    raise exception 'discount_invalid' using errcode = '22023';
  end if;
  if v_plans is not null and (cardinality(v_plans) > 50
     or exists (select 1 from unnest(v_plans) k where not exists (select 1 from billing.plans p where p.key = k))) then
    raise exception 'plans_invalid' using errcode = '22023';
  end if;
  if p_charges is not null and p_charges not between 1 and 60 then
    raise exception 'charges_invalid' using errcode = '22023';
  end if;
  if p_max_uses is not null and p_max_uses not between 1 and 100000 then
    raise exception 'uses_invalid' using errcode = '22023';
  end if;
  if char_length(v_note) not between 8 and 500 then
    raise exception 'note_invalid' using errcode = '22023';
  end if;

  select * into old from billing.coupons c where c.code = v_code for update;
  if old.code is null then
    if p_valid_until is not null and p_valid_until <= now() then
      raise exception 'until_invalid' using errcode = '22023';
    end if;
    insert into billing.coupons (code, percent, amount_cents, plans, charges, max_uses, valid_until, active, note,
                                 created_by)
    values (v_code, p_percent, p_amount, v_plans, p_charges, p_max_uses, p_valid_until, p_active, v_note, auth.uid());
    outcome := 'created';
  elsif (old.percent, old.amount_cents, old.plans, old.charges, old.max_uses, old.valid_until, old.active, old.note)
        is not distinct from (p_percent, p_amount, v_plans, p_charges, p_max_uses, p_valid_until, p_active, v_note) then
    return 'unchanged';
  else
    update billing.coupons c
    set percent = p_percent, amount_cents = p_amount, plans = v_plans, charges = p_charges, max_uses = p_max_uses,
        valid_until = p_valid_until, active = p_active, note = v_note, updated_at = now()
    where c.code = v_code;
    outcome := 'saved';
  end if;
  perform private.record_audit('admin.coupon_saved', null, 'coupon', v_code, jsonb_build_object(
    'outcome', outcome, 'percent', p_percent, 'amount_cents', p_amount, 'plans', v_plans, 'charges', p_charges,
    'max_uses', p_max_uses, 'valid_until', p_valid_until, 'active', p_active, 'note', v_note));
  return outcome;
end
$$;
