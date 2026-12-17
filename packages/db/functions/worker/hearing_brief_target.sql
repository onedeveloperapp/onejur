-- What writing a hearing's guide reads (parity TB-051): the hearing, the case's area, who claims and how much, the
-- client's account in order, the documents accepted, the latest piece issued; for a hearing still scheduled, in the
-- future, whose guide was never written for this day and hour. Null otherwise.
create or replace function worker.hearing_brief_target(p_hearing uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', h.org_id, 'case_id', h.case_id, 'starts_at', h.starts_at,
    'audiencia', jsonb_build_object('tipo', h.kind, 'modo', h.mode),
    'area', (select a.name from cases.cases c join core.firm_areas a on a.id = c.area_id where c.id = h.case_id),
    'pedidos', coalesce((select jsonb_agg(jsonb_build_object('quem', 'autor ' || cl.position + 1,
                                                             'centavos', cl.claim_cents) order by cl.position)
                         from lawsuits.claimants cl where cl.lawsuit_id = h.lawsuit_id), '[]'::jsonb),
    'parte_contraria', (select string_agg(o.item ->> 'name', '; ' order by o.n)
                        from lawsuits.lawsuits l,
                             jsonb_array_elements(private.lawsuit_opponents(l.opponent_name, l.opponent_doc,
                                                                            l.other_opponents))
                               with ordinality as o(item, n)
                        where l.id = h.lawsuit_id),
    'relato', (select left(o.chronology, 12000) from cases.account_order o where o.case_id = h.case_id),
    'documentos', coalesce((select jsonb_agg(distinct d.kind) from docs.case_documents d
                            where d.case_id = h.case_id and d.state = 'accepted'), '[]'::jsonb),
    'peca', (select left(v.body, 20000) from lawsuits.pieces p
             join lawsuits.piece_versions v on v.piece_id = p.id
             where p.lawsuit_id = h.lawsuit_id and p.status = 'issued' and p.sent_at is null
             order by v.number desc limit 1))
  from lawsuits.hearings h
  where h.id = p_hearing and h.status = 'scheduled' and h.starts_at > now()
    and private.hearing_brief_due(h.starts_at) <= now()
    and not exists (select 1 from lawsuits.hearing_briefs b where b.hearing_id = h.id and b.for_starts_at = h.starts_at)
$$;
