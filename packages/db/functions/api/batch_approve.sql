-- A lawyer approves, at aal2, the ready packages of the lawsuits they sign in one court's system, to be filed by their
-- own way there (parity TB-089): only theirs, only packages nothing holds and nothing may have sent, each a submission
-- of its own, reserved at once so no other batch takes it. A test firm's go to the test court, never a real court's
-- screen. By hand there is no batch: the lawyer files with the guide and keeps the receipt. Where the firm's MNI credential
-- is given, OneJur files the batch through the court's channel (D53). Returns the batch.
create or replace function api.batch_approve(p_court text, p_system text, p_packages uuid[]) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado']::core.firm_function[]);
  me uuid := auth.uid();
  v_key text := private.filing_system_key(p_court, p_system);
  v_way text := private.filing_way_of(me, firm, v_key);
  v_batch uuid;
  v_count int;
begin
  if v_way = 'hand' then
    raise exception 'way_is_hand' using errcode = '22023';
  end if;
  -- The extension runs the batch in the lawyer's own session: it must be linked. OneJur's browser needs the lawyer's
  -- court login there. Never a batch left approved with nobody to run it.
  if v_way = 'extension' and not exists (select 1 from filing.extension_links e where e.user_id = me and e.org_id = firm
                                         and e.linked_at is not null and e.ended_at is null) then
    raise exception 'extension_not_linked' using errcode = '22023';
  end if;
  if v_way = 'browser' and not exists (
       select 1 from core.connections c join ref.screen_systems s on s.key = private.screen_key_of(v_key)
       where c.org_id = firm and c.owner_id = me and c.custody = 'court_login'
         and c.provider = 'court.' || lower(s.court) || '.' || s.system and c.status in ('connected', 'error')) then
    raise exception 'court_login_missing' using errcode = '22023';
  end if;
  if v_way = 'mni' and private.mni_connection_of(firm, v_key) is null then
    raise exception 'mni_credential_missing' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_packages), 0) = 0 then
    raise exception 'batch_empty' using errcode = '22023';
  end if;
  -- Every package asked must be ready, of a lawsuit the lawyer signs, in that system, with no live sending.
  -- (private.court_worker already asked aal2: the second factor of this session.)
  select count(*) into v_count
  from filing.packages k
  join lawsuits.lawsuits l on l.id = k.lawsuit_id
  where k.id = any (p_packages) and k.org_id = firm and k.status = 'built' and cardinality(k.holds) = 0
    and k.hold_rule is not null and l.status = 'planned' and l.court = p_court and k.system = p_system
    and exists (select 1 from lawsuits.lawyers w where w.lawsuit_id = l.id and w.user_id = me)
    and not exists (select 1 from filing.submissions s where s.package_id = k.id
                    and s.state in ('reserved', 'sending', 'unknown', 'filed'));
  if v_count <> cardinality(p_packages) then
    raise exception 'batch_not_ready' using errcode = '22023';
  end if;
  insert into filing.batches (org_id, user_id, system_key, way, status, turn)
  values (firm, me, v_key, v_way, 'approved', case when v_way = 'test_court' then 'court' else 'platform' end)
  returning id into v_batch;
  insert into filing.submissions (org_id, package_id, lawsuit_id, channel, state, batch_id, created_by)
  select firm, k.id, k.lawsuit_id, v_way, 'reserved', v_batch, me
  from filing.packages k where k.id = any (p_packages);
  perform private.attention_close('filing.package_ready', firm, 'package', x::text) from unnest(p_packages) x;
  perform private.enqueue('filing.browser_batch', v_batch::text, firm) where v_way = 'browser';
  perform private.enqueue('filing.mni_batch', v_batch::text, firm) where v_way = 'mni';
  perform private.record_audit('filing.batch_approved', firm, 'batch', v_batch::text,
    jsonb_build_object('way', v_way, 'count', v_count, 'system', v_key));
  return v_batch;
end
$$;
