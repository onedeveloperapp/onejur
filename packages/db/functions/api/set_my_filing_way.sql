-- A lawyer chooses how they file in one court's system (parity TB-087): OneJur's browser with their court login, the
-- extension in their own session, or by hand with the guide; only a way the firm allows and the court's screen offers,
-- with the version of the lawyer's filing terms in force. Only for themself.
create or replace function api.set_my_filing_way(p_court text, p_system text, p_way text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado']::core.firm_function[]);
  v_key text := private.filing_system_key(p_court, p_system);
begin
  if p_way is null or p_way not in ('browser', 'extension', 'hand') then
    raise exception 'way_unknown' using errcode = '22023';
  end if;
  if not exists (select 1 from ref.court_systems s where s.court = p_court and s.system = p_system) then
    raise exception 'system_unknown' using errcode = '22023';
  end if;
  if p_way <> 'hand' then
    if not p_way = any (coalesce((select f.ways from filing.firm_settings f where f.org_id = firm),
                                 array['browser', 'extension', 'hand'])) then
      raise exception 'way_not_allowed' using errcode = '22023';
    end if;
    if not exists (select 1 from ref.screen_systems s where s.court = p_court and s.system = p_system
                   and p_way = any (s.ways)) then
      raise exception 'way_not_here' using errcode = '22023';
    end if;
  end if;
  insert into filing.lawyer_ways as w (user_id, org_id, system_key, way, terms_version, chosen_at)
  values (auth.uid(), firm, v_key, p_way,
          (select max(t.version) from core.consent_terms t where t.key = 'protocolo-advogado' and t.retired_at is null), now())
  on conflict (user_id, org_id, system_key) do update set way = excluded.way, terms_version = excluded.terms_version,
    chosen_at = now();
  perform private.attention_close('filing.way_to_choose', firm, 'system', auth.uid()::text || ':' || v_key);
  perform private.record_audit('filing.lawyer_way', firm, 'system', v_key, jsonb_build_object('way', p_way));
end
$$;
