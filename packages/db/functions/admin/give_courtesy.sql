-- The operator gives a firm a plan as a courtesy (parity ID-056; D5, D6), until a moment or with no end, with a note of
-- 8 to 500 characters. Refused while the firm has a subscription at the provider (one waiting for its payment, active
-- or late): what the firm pays for is ended by the firm, never covered by a courtesy. What the firm may is written
-- again at once. Returns given or unchanged.
create or replace function admin.give_courtesy(p_firm uuid, p_plan text, p_until timestamptz, p_note text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  note text := btrim(coalesce(p_note, ''));
  old billing.courtesies;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if char_length(note) not between 8 and 500 then
    raise exception 'note_invalid' using errcode = '22023';
  end if;
  if p_until is not null and p_until <= now() then
    raise exception 'until_invalid' using errcode = '22023';
  end if;
  perform 1 from core.firm_entitlements e where e.org_id = p_firm for update;
  if not found then
    raise exception 'firm_not_found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from billing.plans p where p.key = p_plan) then
    raise exception 'plan_not_found' using errcode = 'P0002';
  end if;
  if exists (select 1 from billing.subscriptions s
             where s.org_id = p_firm and s.status in ('checkout', 'active', 'past_due')) then
    raise exception 'subscribed' using errcode = '22023';
  end if;
  select * into old from billing.courtesies c where c.org_id = p_firm;
  if old.org_id is not null and (old.plan_key, old.until) is not distinct from (p_plan, p_until) then
    return 'unchanged';
  end if;
  insert into billing.courtesies (org_id, plan_key, until, note, given_by)
  values (p_firm, p_plan, p_until, note, auth.uid())
  on conflict (org_id) do update
  set plan_key = excluded.plan_key, until = excluded.until, note = excluded.note, given_by = excluded.given_by,
      given_at = now();
  perform private.billing_settle(p_firm);
  perform private.record_audit('admin.courtesy_given', p_firm, 'firm', p_firm::text,
    jsonb_build_object('plan', p_plan, 'until', p_until, 'note', note));
  return 'given';
end
$$;
