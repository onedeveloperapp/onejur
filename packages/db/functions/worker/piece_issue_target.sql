-- What the worker issues an approved piece from (parity IA-039): the version approved, the lawsuit's facts the marks
-- are filled with (the court's kind, comarca and unit, the opposing parties, each claimant as the record holds them with
-- the value, free justice and priority, the lawyers with their registrations), the firm's paper when its letterhead is
-- ready and confirmed, and the case's number. Null when the piece is not approved or is issued already.
create or replace function worker.piece_issue_target(p_piece uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', p.org_id, 'case_number', c.number, 'firm', (select f.name from core.firms f where f.id = p.org_id),
    'body', (select v.body from lawsuits.piece_versions v where v.piece_id = p.id and v.number = p.approved_version),
    'lawsuit', jsonb_build_object(
      'kind', l.kind, 'comarca', l.comarca, 'unit', l.unit, 'opponentName', l.opponent_name,
      'opponentDoc', l.opponent_doc,
      'opponents', private.lawsuit_opponents(l.opponent_name, l.opponent_doc, l.other_opponents),
      'claimants', coalesce((
        select jsonb_agg(jsonb_build_object(
            'name', pe.full_name, 'nationality', pe.nationality, 'maritalStatus', pe.marital_status,
            'profession', pe.profession, 'cpf', pe.cpf,
            'address', case when pe.street is not null and pe.city is not null and pe.postal_code is not null then
              concat_ws(', ', pe.street, pe.address_number, pe.complement, pe.district, pe.city || '/' || pe.uf,
                        'CEP ' || substr(pe.postal_code, 1, 5) || '-' || substr(pe.postal_code, 6, 3)) end,
            'claimCents', k.claim_cents, 'freeJustice', k.free_justice, 'priority', k.priority)
          order by k.position)
        from lawsuits.claimants k join cases.parties pa on pa.id = k.party_id join core.people pe on pe.id = pa.person_id
        where k.lawsuit_id = l.id), '[]'::jsonb),
      'lawyers', coalesce((
        select jsonb_agg(jsonb_build_object('name', pr.display_name,
            'registrations', coalesce((select jsonb_agg('OAB/' || b.uf || ' ' || b.number order by b.kind, b.uf)
                                       from core.bar_registrations b where b.user_id = w.user_id), '[]'::jsonb))
          order by w.position)
        from lawsuits.lawyers w join core.profiles pr on pr.id = w.user_id where w.lawsuit_id = l.id), '[]'::jsonb)),
    'letterhead', (select jsonb_build_object('bucket', lf.bucket, 'path', lf.path,
                     'first', lh.paper -> 'first', 'rest', lh.paper -> 'rest')
                   from core.firm_letterheads lh
                   join docs.files lf on lf.id = lh.paper_file_id and lf.state = 'stored'
                   where lh.org_id = p.org_id and lh.state = 'ready' and lh.confirmed_at is not null))
  from lawsuits.pieces p
  join lawsuits.lawsuits l on l.id = p.lawsuit_id
  join cases.cases c on c.id = p.case_id
  where p.id = p_piece and p.status = 'approved' and p.file_id is null
$$;
