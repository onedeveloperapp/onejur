-- How whoever reads files in the courts (parity TB-110, TB-111; docs/PLANO.md 4.3, the person's filing profile): the
-- ways the firm allows and whether who decides for it said them; for a partner or a lawyer, the courts' systems they
-- are asked about with the way they chose in each (none until they say one) and their court login there as a state
-- only, never the login; their linked extension and their cloud signature as the filing queue reads them. The systems
-- asked are those of OneJur's screens in the states the firm works in, the states of their registrations at the bar,
-- the courts of the firm's lawsuits and the systems they already chose in; none while nothing of that names one (the
-- review of 2026-12-17, settings-setup-5: a lawyer was asked about every system OneJur knows, in states the firm never
-- works in), and 'owed' says whether their own way is still owed (core.my_filing, stored when it changes). Before who
-- decides for the firm says its ways, by hand is the only one (parity: none automated before the firm chose). The filing terms in force, the firm's and the lawyer's, go with it for the screen that asks the risk to be
-- read where an automated way is turned on. Null for anybody outside a firm or below the second factor.
create or replace function api.filing_profile() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  me uuid := auth.uid();
  v_lawyer boolean;
  v_states text[];
  v_systems jsonb;
begin
  if me is null or firm is null or not private.aal_ok() then
    return null;
  end if;
  v_lawyer := coalesce(private.firm_function() in ('socio', 'advogado'), false);
  if v_lawyer then
    v_states := array(
      select unnest(o.states) from core.firm_operation o where o.org_id = firm
      union
      select b.uf from core.bar_registrations b where b.user_id = me);
    with asked as (
      select s.court, s.system
      from ref.screen_systems s
      join ref.courts c on c.acronym = s.court
      where c.ufs && v_states
         or exists (select 1 from lawsuits.lawsuits l where l.org_id = firm and l.court = s.court)
         or exists (select 1 from filing.lawyer_ways w where w.user_id = me and w.org_id = firm
                    and w.system_key = private.filing_system_key(s.court, s.system))
    ),
    shown as (
      select s.* from ref.screen_systems s
      where exists (select 1 from asked a where a.court = s.court and a.system = s.system)
    )
    select coalesce(jsonb_agg(jsonb_build_object(
        'key', private.filing_system_key(s.court, s.system), 'court', s.court, 'system', s.system, 'name', s.name,
        'screen_ways', to_jsonb(s.ways),
        'chosen', (select w.way from filing.lawyer_ways w where w.user_id = me and w.org_id = firm
                   and w.system_key = private.filing_system_key(s.court, s.system)),
        'login', (select jsonb_build_object('connection', c.id, 'status', c.status, 'since', c.updated_at,
                                            'check', c.court_check, 'checked_at', c.court_checked_at)
                  from core.connections c
                  where c.org_id = firm and c.owner_id = me and c.custody = 'court_login' and c.status <> 'disconnected'
                    and c.provider = 'court.' || lower(s.court) || '.' || s.system
                  order by c.updated_at desc limit 1))
        order by s.court, s.system), '[]'::jsonb)
    into v_systems
    from shown s;
  end if;
  return jsonb_build_object(
    'lawyer', v_lawyer,
    'test_firm', exists (select 1 from core.firm_entitlements e where e.org_id = firm and e.test_since is not null),
    'can_decide', private.decides(),
    'firm_decided', exists (select 1 from filing.firm_settings f where f.org_id = firm),
    'firm_ways', coalesce((select to_jsonb(f.ways) from filing.firm_settings f where f.org_id = firm),
                          '["hand"]'::jsonb),
    'terms', private.filing_terms(),
    -- The fact of the person's step (private.setup_owed, core.my_filing): they said a way once.
    'said', v_lawyer and exists (select 1 from filing.lawyer_ways w where w.user_id = me and w.org_id = firm),
    'owed', exists (select 1 from ops.attention a where a.org_id = firm and a.kind = 'core.my_filing'
                    and a.subject_type = 'person' and a.subject_id = me::text),
    'systems', coalesce(v_systems, '[]'::jsonb),
    'extension', case when v_lawyer then (
      select jsonb_build_object('link', e.id, 'linked_at', e.linked_at, 'version', e.version)
      from filing.extension_links e where e.user_id = me and e.org_id = firm and e.linked_at is not null
        and e.ended_at is null order by e.linked_at desc limit 1) end,
    'my_cpf', case when v_lawyer then (
      select '***.' || substr(l.cpf, 7, 3) || '-' || substr(l.cpf, 10, 2) from core.lawyer_cpfs l
      where l.user_id = me) end,
    'cloud', case when v_lawyer then (
      select jsonb_build_object('status', c.status, 'expires_at', c.expires_at, 'provider', substr(c.provider, 5))
      from core.connections c where c.org_id = firm and c.owner_id = me and c.custody = 'cloud_signature'
        and c.status <> 'disconnected' order by c.updated_at desc limit 1) end,
    'pscs', case when v_lawyer then coalesce((
      select jsonb_agg(jsonb_build_object('slug', p.slug, 'name', p.name) order by p.name)
      from ref.psc_providers p where p.active), '[]'::jsonb) else '[]'::jsonb end,
    -- The certificates the lawyer said, by system (TB-077): never the certificate itself.
    'certificates', case when v_lawyer then api.my_certificates() else '[]'::jsonb end);
end
$$;
