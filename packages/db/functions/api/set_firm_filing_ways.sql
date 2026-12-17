-- Who decides for the firm says the ways its lawyers may file by (parity TB-087): by hand always, OneJur's browser and
-- the extension as the firm allows, with the version of the firm's filing terms in force. An automated way the firm
-- did not allow before is turned on only with who decides aware of the risk on the courts' screens, said on the screen
-- as they turn it on (p_aware): refused filing_risk_unaware without it. Who, when and the version stay on the record.
drop function if exists api.set_firm_filing_ways(text[]);
create or replace function api.set_firm_filing_ways(p_ways text[], p_aware boolean default false) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_ways text[] := array(select distinct w from unnest(coalesce(p_ways, '{}'::text[])) w order by 1);
  v_before text[];
  v_terms int := (select max(t.version) from core.consent_terms t where t.key = 'protocolo-escritorio'
                  and t.retired_at is null);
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
  if not 'hand' = any (v_ways) then
    v_ways := array_append(v_ways, 'hand');
  end if;
  if not v_ways <@ array['browser', 'extension', 'hand']::text[] then
    raise exception 'way_unknown' using errcode = '22023';
  end if;
  v_before := coalesce((select f.ways from filing.firm_settings f where f.org_id = firm), array['hand']);
  if not coalesce(p_aware, false)
     and exists (select 1 from unnest(v_ways) w where w <> 'hand' and not w = any (v_before)) then
    raise exception 'filing_risk_unaware' using errcode = '22023';
  end if;
  insert into filing.firm_settings as f (org_id, ways, terms_version, decided_by, decided_at)
  values (firm, v_ways, v_terms, auth.uid(), now())
  on conflict (org_id) do update set ways = excluded.ways, terms_version = excluded.terms_version,
    decided_by = excluded.decided_by, decided_at = now();
  perform private.record_audit('filing.firm_ways', firm, 'firm', firm::text,
    jsonb_build_object('ways', to_jsonb(v_ways), 'aware', coalesce(p_aware, false), 'terms_version', v_terms));
end
$$;
