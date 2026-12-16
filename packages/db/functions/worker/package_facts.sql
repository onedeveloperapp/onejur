-- What the one rule of what holds a package reads (parity TB-073; @onejur/rules/protocolo): the fingerprint it was
-- built for and the lawsuit's now, the petition issued, the claimants' powers of attorney still unsigned, who signs,
-- whether the case holds, the files still to be signed, the problems of its files and its sendings to the court. Null
-- for a package not built.
create or replace function worker.package_facts(p_package uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'builtFor', k.built_for,
    'lawsuitNow', private.lawsuit_fingerprint(l.id),
    'pieceIssued', exists (select 1 from lawsuits.pieces p where p.lawsuit_id = l.id and p.status = 'issued'),
    'powersMissing', (select count(*)::int from lawsuits.claimants cl
                      where cl.lawsuit_id = l.id
                        and not exists (select 1 from docs.case_papers cp
                                        join docs.signature_envelopes e on e.paper_id = cp.id and e.state = 'signed'
                                        where cp.party_id = cl.party_id and cp.kind = 'power_of_attorney')),
    'signers', (select count(*)::int from lawsuits.lawyers w where w.lawsuit_id = l.id),
    'caseHolds', c.stage in ('closed', 'refused')
                 or exists (select 1 from cases.case_pauses x where x.case_id = c.id and x.ended_at is null),
    'filesToSign', (select count(*)::int from filing.package_items i
                    join lateral private.court_system_row(l.court, l.kind, k.system) s on s.signed_files = 'p7s'
                    where i.package_id = k.id and i.signed_file_id is null),
    -- The court's screen refuses a claimant with no e-mail and mobile (TB-081; the eproc of TJSP): who answers for a
    -- minor is asked in their place.
    'contactMissing', exists (
      select 1 from ref.screen_systems z
      where z.key = private.screen_key_of(private.filing_system_key(l.court, k.system)) and z.asks_contact
        and exists (select 1 from lawsuits.claimants cl
                    join cases.parties pa on pa.id = cl.party_id
                    join core.people pe on pe.id = coalesce(
                      (select g.person_id from cases.parties g where g.guardian_of = pa.id order by g.position limit 1),
                      pa.person_id)
                    where cl.lawsuit_id = l.id and (pe.email is null or pe.phone is null))),
    -- A case of an area files under the class a lawyer confirmed (TB-019), against the party it names.
    'classConfirmed', case when c.area_id is null then null else l.class_confirmed_at is not null end,
    'opponentMissing', c.area_id is not null and l.opponent_name is null,
    -- The court's system OneJur named waits for a person's approval (TB-017).
    'systemApproved', l.system is null or l.system_approved_at is not null,
    'problems', jsonb_array_length(k.problems),
    'submissions', coalesce((select jsonb_agg(jsonb_build_object('state', s.state)) from filing.submissions s
                             where s.package_id = k.id), '[]'::jsonb))
  from filing.packages k
  join lawsuits.lawsuits l on l.id = k.lawsuit_id
  join cases.cases c on c.id = k.case_id
  where k.id = p_package and k.status = 'built'
$$;
