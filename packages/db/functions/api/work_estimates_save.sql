-- Who decides for the firm sets its estimates (parity TR-050): the minutes a person would take for each kind named
-- (null goes back to OneJur's) and, when asked, the average cost of an hour (null says none). At aal2, never in a support
-- visit; on the record with the kinds changed, never with the cost.
create or replace function api.work_estimates_save(p_minutes jsonb, p_set_cost boolean, p_cost_cents int)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  e record;
  v_kinds text[] := '{}';
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if not private.decides() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_minutes is not null and jsonb_typeof(p_minutes) <> 'object' then
    raise exception 'invalid' using errcode = '22023';
  end if;
  for e in select key, value from jsonb_each(coalesce(p_minutes, '{}'::jsonb)) loop
    if not exists (select 1 from ref.work_kinds k where k.kind = e.key and k.family is not null) then
      raise exception 'kind_unknown' using errcode = '22023';
    end if;
    if jsonb_typeof(e.value) = 'null' then
      delete from core.firm_work_minutes where org_id = firm and kind = e.key;
    elsif jsonb_typeof(e.value) = 'number' and (e.value #>> '{}')::numeric between 0 and 600 then
      insert into core.firm_work_minutes (org_id, kind, minutes, updated_by)
      values (firm, e.key, round((e.value #>> '{}')::numeric, 1), auth.uid())
      on conflict (org_id, kind) do update set minutes = excluded.minutes, updated_by = excluded.updated_by,
        updated_at = now();
    else
      raise exception 'minutes_invalid' using errcode = '22023';
    end if;
    v_kinds := v_kinds || e.key;
  end loop;
  if p_set_cost then
    if p_cost_cents is null then
      delete from core.firm_work_cost where org_id = firm;
    elsif p_cost_cents between 1 and 10000000 then
      insert into core.firm_work_cost (org_id, hour_cents, updated_by) values (firm, p_cost_cents, auth.uid())
      on conflict (org_id) do update set hour_cents = excluded.hour_cents, updated_by = excluded.updated_by,
        updated_at = now();
    else
      raise exception 'cost_invalid' using errcode = '22023';
    end if;
  end if;
  perform private.record_audit('core.work_estimates_saved', firm, 'firm', firm::text,
    jsonb_build_object('kinds', to_jsonb(v_kinds), 'cost', p_set_cost));
end
$$;
