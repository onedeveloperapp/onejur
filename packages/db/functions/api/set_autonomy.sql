-- Who decides for the firm (a partner, or who manages the firm account) chooses how OneJur takes one decision (parity
-- IA-019): OneJur decides alone, OneJur decides and a share waits for a person (20% unless said), or a person decides
-- every one. Only among the modes the decision allows, only a decision of the core or of a module the firm has, in a
-- session with the second factor; it holds from then on. Returns changed or unchanged.
create or replace function api.set_autonomy(p_decision text, p_mode text, p_sample_percent int default null)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  uid uuid := auth.uid();
  d ai.autonomy_decisions;
  before ai.firm_autonomy;
  pct int;
begin
  if uid is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if not (private.firm_role() in ('owner', 'admin') or private.firm_function() = 'socio') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into d from ai.autonomy_decisions x where x.key = p_decision;
  if d.key is null or (d.module_key is not null and not exists (
    select 1 from core.firm_modules fm where fm.org_id = firm and fm.module_key = d.module_key
  )) then
    raise exception 'decision_unknown' using errcode = 'P0002';
  end if;
  if p_mode is null or not (p_mode = any (d.modes)) then
    raise exception 'mode_invalid' using errcode = '22023';
  end if;
  pct := case when p_mode = 'sampled' then coalesce(p_sample_percent, 20) else 20 end;
  if pct not between 1 and 100 then
    raise exception 'sample_invalid' using errcode = '22023';
  end if;
  select * into before from ai.firm_autonomy f where f.org_id = firm and f.decision = d.key for update;
  if coalesce(before.mode, d.default_mode) = p_mode
     and (p_mode <> 'sampled' or coalesce(before.sample_percent, 20) = pct) then
    return 'unchanged';
  end if;
  insert into ai.firm_autonomy as f (org_id, decision, mode, sample_percent, changed_by, changed_at)
  values (firm, d.key, p_mode, pct, uid, now())
  on conflict (org_id, decision) do update
  set mode = excluded.mode, sample_percent = excluded.sample_percent, changed_by = excluded.changed_by,
      changed_at = excluded.changed_at;
  perform private.record_audit('ai.autonomy_changed', firm, 'decision', d.key,
    jsonb_build_object('from', coalesce(before.mode, d.default_mode), 'to', p_mode,
                       'sample_percent', case when p_mode = 'sampled' then pct end));
  return 'changed';
end
$$;
