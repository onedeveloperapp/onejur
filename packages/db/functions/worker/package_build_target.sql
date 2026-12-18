-- What the build of a filing package reads (parity TB-072): the system and its limits, and the sources in their
-- order: the issued petition, each claimant's signed power of attorney and their accepted documents, then the proofs
-- and documents a lawyer attached to the lawsuit (2026-12-17), each file with where it is stored. Null for a package
-- no longer being built. An attachment whose bytes the package already takes (the petition, sent or issued, a signed
-- power of attorney, a client's accepted document, or an earlier attachment) is left out, so the court gets each file
-- once (the review of 2026-12-18: an identity and a proof of address attached again went to the package twice and
-- three times); the case's card says which it repeats (api.case_pieces).
create or replace function worker.package_build_target(p_package uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', k.org_id, 'case_number', (select c.number from cases.cases c where c.id = k.case_id),
    'system', k.system,
    'max_file_bytes', s.max_file_bytes, 'max_petition_bytes', s.max_petition_bytes,
    'name_max', coalesce(((select private.knobs()) ->> 'filing_name_max')::int, 80),
    'built_for', private.lawsuit_fingerprint(l.id),
    'sources', coalesce((
      select jsonb_agg(x.src order by x.ord, x.pos)
      from (
        select 0 as ord, 0 as pos, jsonb_build_object('key', 'piece:' || p.id, 'kind', 'petition', 'label', 'Petição inicial',
                 'person', null, 'file_id', f.id, 'bucket', f.bucket, 'path', f.path, 'mime', f.mime, 'bytes', f.bytes,
                 'pages', f.pages) as src
        from lawsuits.pieces p join docs.files f on f.id = p.file_id and f.state = 'stored'
        where p.lawsuit_id = l.id and p.status = 'issued'
        union all
        select 1, cl.position, jsonb_build_object('key', 'power:' || e.id, 'kind', 'power_of_attorney',
                 'label', 'Procuração', 'person', pe.full_name, 'file_id', f.id, 'bucket', f.bucket, 'path', f.path,
                 'mime', f.mime, 'bytes', f.bytes, 'pages', f.pages)
        from lawsuits.claimants cl
        join cases.parties pa on pa.id = cl.party_id
        join core.people pe on pe.id = pa.person_id
        join docs.case_papers cp on cp.party_id = cl.party_id and cp.kind = 'power_of_attorney' and cp.state = 'issued'
        join lateral (select * from docs.signature_envelopes e where e.paper_id = cp.id and e.state = 'signed'
                      order by e.created_at desc limit 1) e on true
        join docs.files f on f.id = e.signed_file_id and f.state = 'stored'
        where cl.lawsuit_id = l.id
        union all
        select 2, cl.position, jsonb_build_object('key', 'document:' || d.id, 'kind', d.kind,
                 'label', d.kind, 'person', pe.full_name, 'file_id', f.id, 'bucket', f.bucket, 'path', f.path,
                 'mime', f.mime, 'bytes', f.bytes, 'pages', f.pages)
        from lawsuits.claimants cl
        join cases.parties pa on pa.id = cl.party_id
        join core.people pe on pe.id = pa.person_id
        join docs.case_documents d on d.case_id = l.case_id and d.party_id = cl.party_id and d.state = 'accepted'
        join docs.files f on f.id = d.file_id and f.state = 'stored'
        where cl.lawsuit_id = l.id
        union all
        select 3, a.position, jsonb_build_object('key', 'attachment:' || a.id, 'kind', 'evidence', 'label', a.label,
                 'person', null, 'file_id', f.id, 'bucket', f.bucket, 'path', f.path, 'mime', f.mime,
                 'bytes', f.bytes, 'pages', f.pages)
        from lawsuits.attachments a
        join docs.files f on f.id = a.file_id and f.state = 'stored'
        where a.lawsuit_id = l.id
          and not exists (select 1 from lawsuits.pieces pp
                          left join docs.files pf on pf.id = pp.file_id
                          left join docs.files ps on ps.id = pp.source_file_id
                          where pp.lawsuit_id = l.id and f.sha256 in (pf.sha256, ps.sha256))
          and not exists (select 1 from lawsuits.claimants cl
                          join docs.case_papers cp on cp.party_id = cl.party_id and cp.kind = 'power_of_attorney'
                            and cp.state = 'issued'
                          join docs.signature_envelopes e on e.paper_id = cp.id and e.state = 'signed'
                          join docs.files ef on ef.id = e.signed_file_id
                          where cl.lawsuit_id = l.id and ef.sha256 = f.sha256)
          and not exists (select 1 from lawsuits.claimants cl
                          join docs.case_documents d on d.case_id = l.case_id and d.party_id = cl.party_id
                            and d.state = 'accepted'
                          join docs.files df on df.id = d.file_id
                          where cl.lawsuit_id = l.id and df.sha256 = f.sha256)
          and not exists (select 1 from lawsuits.attachments a2 join docs.files f2 on f2.id = a2.file_id
                          where a2.lawsuit_id = l.id and a2.position < a.position and f2.sha256 = f.sha256)
      ) x), '[]'::jsonb))
  from filing.packages k
  join lawsuits.lawsuits l on l.id = k.lawsuit_id
  left join lateral private.court_system_row(l.court, l.kind, k.system) s on true
  where k.id = p_package and k.status = 'building'
$$;
