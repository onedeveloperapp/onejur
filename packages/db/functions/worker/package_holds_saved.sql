-- Keeps what the rule says holds a package (parity TB-073, TB-082, TB-083), with the rule's version: with nothing,
-- the package is ready and waits for the lawsuit's lawyers to file it; a problem only a person resolves (a file the
-- system will not take, nobody to sign) waits for the firm; a lawsuit changed under the package builds it again.
-- Returns the package's word.
create or replace function worker.package_holds_saved(p_package uuid, p_holds text[], p_rule text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  k filing.packages;
  v_lawyer uuid;
begin
  select * into k from filing.packages x where x.id = p_package and x.status = 'built' for update;
  if not found then
    return 'not_due';
  end if;
  if 'lawsuit_changed' = any (p_holds) and not ('may_be_at_court' = any (p_holds)) then
    perform private.package_start(k.lawsuit_id, true);
    return 'rebuilding';
  end if;
  update filing.packages set holds = coalesce(p_holds, '{}'), hold_rule = p_rule, updated_at = now() where id = k.id;
  if cardinality(coalesce(p_holds, '{}')) = 0 then
    select w.user_id into v_lawyer from lawsuits.lawyers w where w.lawsuit_id = k.lawsuit_id order by w.position limit 1;
    perform private.attention_open('filing.package_ready', k.org_id, 'package', k.id::text, k.case_id, v_lawyer);
    -- Ready from now, unless it was ready before: its lawyers are reminded after the days of the setting (TB-082).
    update filing.packages set ready_at = coalesce(ready_at, now()) where id = k.id returning * into k;
    perform private.enqueue('filing.wait_reminder', k.id::text, k.org_id, '{}'::jsonb,
      private.filing_wait_due(k.ready_at, k.waits_told + 1));
    -- A lawyer who never said how they file in this court's system is asked in place (TB-095).
    perform private.attention_open('filing.way_to_choose', a.org_id, a.subject_type, a.subject_id, a.case_id, a.for_user,
      null, null, null, a.detail)
    from private.attention_way_to_choose() a where a.org_id = k.org_id and a.case_id = k.case_id;
  else
    perform private.attention_close('filing.package_ready', k.org_id, 'package', k.id::text);
    update filing.packages set ready_at = null, waits_told = 0 where id = k.id;
  end if;
  if p_holds && array['package_problem', 'no_signer']::text[] then
    perform private.attention_open('filing.package_problem', k.org_id, 'package', k.id::text, k.case_id);
  else
    perform private.attention_close('filing.package_problem', k.org_id, 'package', k.id::text);
  end if;
  -- Files to sign go to the lawsuit's lawyer's cloud signature when one is live (TB-076); with none, the lawyer is
  -- asked to authorize OneJur at their PSC (TB-075).
  if 'files_to_sign' = any (coalesce(p_holds, '{}')) and worker.package_sign_target(k.id) is not null then
    perform private.enqueue('filing.sign_package', k.id::text, k.org_id);
  end if;
  perform private.package_sign_line(k.id);
  if 'contact_missing' = any (coalesce(p_holds, '{}')) then
    perform private.contact_ask(k.case_id);
  end if;
  perform private.attention_open('filing.cloud_signature_missing', a.org_id, a.subject_type, a.subject_id, a.case_id,
    a.for_user)
  from private.attention_cloud_signature_missing() a where a.org_id = k.org_id and a.case_id = k.case_id;
  perform private.enqueue('cases.state', k.case_id::text, k.org_id);
  return case when cardinality(coalesce(p_holds, '{}')) = 0 then 'ready' else 'held' end;
end
$$;
