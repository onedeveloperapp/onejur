-- What OneJur's robot types on the court's screen for a filing (parity TB-090): the lawsuit's court, kind, comarca,
-- class and subject, each claimant with their address and contact (a minor with who answers for them), the opposing
-- parties (the first, and all of them in order), the lawyers who sign it with their CPF and OAB, and the package's
-- files in order. Read by the robot's own code, which types the values; the AI that reads a screen only ever sees what
-- each fact is.
create or replace function worker.screen_to_send(p_submission uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'submission_id', s.id, 'claim', s.claims, 'channel', s.channel, 'batch_id', s.batch_id, 'learning', s.learning,
    'screen_system', private.screen_key_of(private.filing_system_key(l.court, k.system)),
    'org_id', s.org_id, 'case_id', l.case_id, 'proceeding_id', l.id, 'incident', null, 'package_id', k.id,
    'kind', coalesce(l.kind, 'juizado'), 'court', l.court, 'court_state', (select c.uf from ref.courts c where c.acronym = l.court),
    'system', k.system, 'comarca', coalesce(l.comarca, l.forum_city), 'unit', l.unit,
    'value_cents', (select nullif(sum(cl.claim_cents), 0) from lawsuits.claimants cl where cl.lawsuit_id = l.id),
    'claimants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', pe.full_name, 'cpf', pe.cpf, 'birth_date', pe.birth_date, 'street', pe.street,
        'number', pe.address_number, 'complement', pe.complement, 'district', pe.district, 'city', pe.city,
        'state', pe.uf, 'zip', pe.postal_code, 'email', pe.email, 'phone', pe.phone,
        'guardian', (select jsonb_build_object('name', gp.full_name, 'cpf', gp.cpf)
                     from cases.parties g join core.people gp on gp.id = g.person_id
                     where g.guardian_of = pa.id order by g.position limit 1))
        order by cl.position)
      from lawsuits.claimants cl
      join cases.parties pa on pa.id = cl.party_id
      join core.people pe on pe.id = pa.person_id
      where cl.lawsuit_id = l.id), '[]'::jsonb),
    'defendant', case when l.opponent_name is null then null else jsonb_build_object(
      'name', l.opponent_name,
      'cnpj', case when char_length(l.opponent_doc) = 14 then l.opponent_doc end,
      'cpf', case when char_length(l.opponent_doc) = 11 then l.opponent_doc end,
      'person', char_length(l.opponent_doc) = 11) end,
    -- Every defendant, in order, the first being the defendant above (a lawsuit may have more than one).
    'defendants', (select coalesce(jsonb_agg(jsonb_build_object(
                      'name', o ->> 'name',
                      'cnpj', case when char_length(o ->> 'doc') = 14 then o ->> 'doc' end,
                      'cpf', case when char_length(o ->> 'doc') = 11 then o ->> 'doc' end,
                      'person', char_length(o ->> 'doc') = 11) order by n), '[]'::jsonb)
                   from jsonb_array_elements(private.lawsuit_opponents(l.opponent_name, l.opponent_doc,
                                                                       l.other_opponents)) with ordinality as x (o, n)
                   where o ->> 'name' is not null),
    'area_filing', case when l.class_name is null and l.subject is null then null
                        else jsonb_build_object('class', l.class_name, 'subject', l.subject, 'confirmed', true) end,
    'lawyers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', w.user_id, 'name', coalesce(p.display_name, ''),
        'cpf', (select x.cpf from core.lawyer_cpfs x where x.user_id = w.user_id),
        'oab', (select jsonb_build_object('uf', r.uf, 'number', r.number) from core.bar_registrations r
                where r.user_id = w.user_id order by (r.uf = (select c.uf from ref.courts c where c.acronym = l.court)) desc,
                  (r.kind = 'principal') desc limit 1))
        order by w.position)
      from lawsuits.lawyers w join core.profiles p on p.id = w.user_id
      where w.lawsuit_id = l.id), '[]'::jsonb),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'position', i.position, 'name', i.name, 'file_id', i.file_id, 'signed_file_id', i.signed_file_id,
        'document_kind', i.kind, 'storage_path', f.path, 'bucket', f.bucket, 'mime', f.mime,
        'signed_storage_path', sf.path) order by i.position)
      from filing.package_items i
      join docs.files f on f.id = i.file_id
      left join docs.files sf on sf.id = i.signed_file_id
      where i.package_id = k.id), '[]'::jsonb))
  from filing.submissions s
  join filing.packages k on k.id = s.package_id
  join lawsuits.lawsuits l on l.id = s.lawsuit_id
  where s.id = p_submission
$$;
