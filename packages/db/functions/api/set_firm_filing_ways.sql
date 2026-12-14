-- Who decides for the firm says the ways its lawyers may file by (parity TB-087): by hand always, OneJur's browser and
-- the extension as the firm allows, with the version of the firm's filing terms in force.
create or replace function api.set_firm_filing_ways(p_ways text[]) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_ways text[] := array(select distinct w from unnest(coalesce(p_ways, '{}'::text[])) w order by 1);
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
  insert into filing.firm_settings as f (org_id, ways, terms_version, decided_by, decided_at)
  values (firm, v_ways, (select max(t.version) from core.consent_terms t where t.key = 'protocolo-escritorio'
                         and t.retired_at is null), auth.uid(), now())
  on conflict (org_id) do update set ways = excluded.ways, terms_version = excluded.terms_version,
    decided_by = excluded.decided_by, decided_at = now();
  perform private.record_audit('filing.firm_ways', firm, 'firm', firm::text, jsonb_build_object('ways', to_jsonb(v_ways)));
end
$$;
