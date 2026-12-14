-- A lawyer says, for themself, what certificate they file with in a system (parity TB-077): its kind, who issued it,
-- until when it is valid and the checks of their computer done; never the certificate itself. Removed with no kind.
create or replace function api.certificate_save(p_system text, p_kind text, p_issuer text, p_valid_until date,
  p_checks text[]) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado']::core.firm_function[]);
begin
  if p_system not in ('projudi', 'eproc', 'pje', 'esaj', 'outro') then
    raise exception 'system_unknown' using errcode = '22023';
  end if;
  if p_kind is null then
    delete from filing.certificate_inventory where org_id = firm and user_id = auth.uid() and system = p_system;
  else
    begin
      insert into filing.certificate_inventory (org_id, user_id, system, kind, issuer, valid_until, checks,
        station_checked_at)
      values (firm, auth.uid(), p_system, p_kind, nullif(btrim(coalesce(p_issuer, '')), ''), p_valid_until,
        coalesce(p_checks, '{}'), case when cardinality(coalesce(p_checks, '{}')) > 0 then now() end)
      on conflict (org_id, user_id, system) do update set kind = excluded.kind, issuer = excluded.issuer,
        valid_until = excluded.valid_until, checks = excluded.checks,
        station_checked_at = case when excluded.checks is distinct from filing.certificate_inventory.checks
                                       and cardinality(excluded.checks) > 0 then now()
                                  else filing.certificate_inventory.station_checked_at end,
        updated_at = now();
    exception when check_violation then
      raise exception 'certificate_invalid' using errcode = '22023';
    end;
  end if;
  perform private.attention_close('filing.certificate_expiry', firm, 'certificate',
    auth.uid()::text || ':' || p_system);
  perform private.record_audit('filing.certificate_saved', firm, 'person', auth.uid()::text,
    jsonb_build_object('system', p_system, 'kind', p_kind));
end
$$;
