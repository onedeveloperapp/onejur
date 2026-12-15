-- A sócio or a lawyer records what the judge ordered of a minor's part (FI-059): deposited in a judicial account,
-- released to who answers for the minor (then passed on as any part, owed in five days), or with accounts rendered to
-- the court. Until the order the part stays held whole. With the second factor.
create or replace function api.fin_share_minor(p_share uuid, p_order text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('view');
  s fin.shares;
begin
  if coalesce(private.firm_function()::text, '') not in ('socio', 'advogado') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_order is null or p_order not in ('deposited', 'released', 'accounts') then
    raise exception 'order' using errcode = '22023';
  end if;
  select * into s from fin.shares x where x.id = p_share and x.org_id = firm for update;
  if not found then
    raise exception 'share_not_found' using errcode = 'P0002';
  end if;
  if s.status <> 'minor' then
    raise exception 'share_not_minor' using errcode = '22023';
  end if;
  update fin.shares
  set minor_order = p_order, minor_order_by = auth.uid(), minor_order_at = now(),
      status = case when p_order = 'released' then 'owed' else 'minor' end,
      payable_cents = case when p_order = 'released' then payable_cents + held_cents else payable_cents end,
      held_cents = case when p_order = 'released' then 0 else held_cents end,
      held = case when p_order = 'released' then '[]'::jsonb else held end,
      due_on = case when p_order = 'released' then private.brasilia_today() + 5 else due_on end
  where id = s.id;
  perform private.finance_share_lines(s.id);
  perform private.record_audit('fin.share_minor_order', firm, 'share', s.id::text, jsonb_build_object('order', p_order));
  perform private.record_event('case', s.case_id::text, firm, 'case.money_minor_order',
    jsonb_build_object('share', s.id, 'order', p_order));
end
$$;
