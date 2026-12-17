-- The sheet of who files a package by hand, the third way (parity TB-080; the owner of ONE, 2026-11-20): what the
-- court's screen asks, read from the case, opened on request by a person of the firm who works its lawsuits: the
-- lawsuit, its court and screen, its comarca and unit, the value asked (or none: the judge defines it), the CNJ codes of
-- its class and subject, each claimant with their address and contact and who answers for a minor, the opposing parties,
-- the lawyers with their OAB and the package's files. Null for a package not ready, or of another firm.
create or replace function api.package_sheet(p_package uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  k filing.packages;
  l lawsuits.lawsuits;
begin
  select * into k from filing.packages x where x.id = p_package and x.org_id = firm and x.status = 'built';
  if not found then
    return null;
  end if;
  select * into l from lawsuits.lawsuits x where x.id = k.lawsuit_id;
  return jsonb_build_object(
    'package_id', k.id, 'lawsuit_id', l.id, 'case_id', l.case_id, 'kind', coalesce(l.kind, 'juizado'),
    'court', l.court, 'court_state', (select c.uf from ref.courts c where c.acronym = l.court), 'system', k.system,
    'screen', (select jsonb_build_object('key', s.key, 'name', s.name, 'host', s.host, 'login_kind', s.login_kind,
                                         'asks_contact', s.asks_contact)
               from ref.screen_systems s where s.key = private.screen_key_of(private.filing_system_key(l.court, k.system))),
    'comarca', coalesce(l.comarca, l.forum_city), 'unit', l.unit, 'incident', null,
    'value_cents', (select nullif(sum(cl.claim_cents), 0) from lawsuits.claimants cl where cl.lawsuit_id = l.id),
    'codes', jsonb_build_object(
      'class', (select c.code from ref.cnj_codes c where c.kind = 'class' and c.use_key = coalesce(l.kind, 'juizado')),
      'subject', null,
      'moral', (select c.code from ref.cnj_codes c where c.kind = 'subject' and c.use_key = 'moral')),
    'area_filing', case when l.class_name is null and l.subject is null then null
                        else jsonb_build_object('class', l.class_name, 'subject', l.subject) end,
    'claimants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'party_id', pa.id, 'name', pe.full_name, 'cpf', pe.cpf, 'birth_date', pe.birth_date, 'street', pe.street,
        'number', pe.address_number, 'complement', pe.complement, 'district', pe.district, 'city', pe.city,
        'state', pe.uf, 'zip', pe.postal_code, 'email', pe.email, 'phone', pe.phone, 'free_justice', cl.free_justice,
        'guardian', (select jsonb_build_object('name', gp.full_name, 'cpf', gp.cpf, 'email', gp.email, 'phone', gp.phone)
                     from cases.parties g join core.people gp on gp.id = g.person_id
                     where g.guardian_of = pa.id order by g.position limit 1))
        order by cl.position)
      from lawsuits.claimants cl
      join cases.parties pa on pa.id = cl.party_id
      join core.people pe on pe.id = pa.person_id
      where cl.lawsuit_id = l.id), '[]'::jsonb),
    'defendant', case when l.opponent_name is null and l.opponent_doc is null then null else jsonb_build_object(
      'name', l.opponent_name,
      'cnpj', case when char_length(l.opponent_doc) = 14 then l.opponent_doc end,
      'cpf', case when char_length(l.opponent_doc) = 11 then l.opponent_doc end,
      'address', null) end,
    -- Every defendant, in order, the first being the defendant above (a lawsuit may have more than one).
    'defendants', (select coalesce(jsonb_agg(jsonb_build_object(
                      'name', o ->> 'name',
                      'cnpj', case when char_length(o ->> 'doc') = 14 then o ->> 'doc' end,
                      'cpf', case when char_length(o ->> 'doc') = 11 then o ->> 'doc' end,
                      'address', null) order by n), '[]'::jsonb)
                   from jsonb_array_elements(private.lawsuit_opponents(l.opponent_name, l.opponent_doc,
                                                                       l.other_opponents)) with ordinality as x (o, n)),
    'lawyers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', w.user_id, 'name', coalesce(p.display_name, ''),
        'oab', (select jsonb_build_object('uf', r.uf, 'number', r.number) from core.bar_registrations r
                where r.user_id = w.user_id
                order by (r.uf = (select c.uf from ref.courts c where c.acronym = l.court)) desc,
                  (r.kind = 'principal') desc limit 1))
        order by w.position)
      from lawsuits.lawyers w join core.profiles p on p.id = w.user_id
      where w.lawsuit_id = l.id), '[]'::jsonb),
    'files', coalesce((
      select jsonb_agg(jsonb_build_object('position', i.position, 'name', i.name, 'label', i.label, 'kind', i.kind,
                                          'bytes', i.bytes, 'signed', i.signed_file_id is not null)
                       order by i.position)
      from filing.package_items i where i.package_id = k.id), '[]'::jsonb));
end
$$;
