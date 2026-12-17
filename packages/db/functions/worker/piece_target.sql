-- What OneJur writes a piece from (parity IA-032, IA-033): the piece and the lawyer's request for a new version, the
-- current text when it rewrites; the lawsuit (its kind, court, comarca, opposing parties and subject); the case's facts
-- (its area, its type, the client's account in order and whether the client confirmed it, the answers to its questions);
-- the model it writes from, the firm's own default petition of the use (the area's, the module's, the general) first,
-- else the platform's of the case's module; the library (the firm's live sources and the platform's general ones and
-- the module's); and the names of the case's people, which the AI never reads. Null when the piece is not writing.
create or replace function worker.piece_target(p_piece uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', p.org_id, 'case_id', p.case_id, 'revise_note', p.revise_note, 'version', p.version,
    'body', (select v.body from lawsuits.piece_versions v where v.piece_id = p.id and v.number = p.version),
    'lawsuit', jsonb_build_object('kind', l.kind, 'court', l.court, 'comarca', l.comarca, 'subject', l.subject,
                                  'opponent', l.opponent_name,
                                  'opponents', private.lawsuit_opponents(l.opponent_name, l.opponent_doc,
                                                                         l.other_opponents)),
    'facts', jsonb_build_object(
      'area', (select a.name from core.firm_areas a where a.id = c.area_id),
      'tipo_de_caso', c.case_type,
      'tipo_de_processo', l.kind,
      'parte_contraria', l.opponent_name,
      -- Every opposing party, in order, the first being parte_contraria: a lawsuit may have more than one.
      'partes_contrarias', (select coalesce(jsonb_agg(jsonb_build_object('nome', o ->> 'name')), '[]'::jsonb)
                            from jsonb_array_elements(private.lawsuit_opponents(l.opponent_name, l.opponent_doc,
                                                                                l.other_opponents)) o),
      'assunto', l.subject,
      'relatos', coalesce((select jsonb_agg(jsonb_build_object('cronologia', o.chronology,
                                              'confirmado_pelo_cliente', o.client_answer = 'confirmed'))
                           from cases.account_order o where o.case_id = c.id and o.chronology is not null), '[]'::jsonb),
      'entrevista', coalesce((select jsonb_agg(jsonb_build_object('pergunta', an.question,
                                                 'resposta', coalesce(an.answer, ''),
                                                 'estado', case when an.answer is null then 'pulada' else 'respondida' end)
                                               order by an.round, an.created_at)
                              from cases.answers an where an.case_id = c.id), '[]'::jsonb)),
    'model', coalesce(
      (select jsonb_build_object('ref', 'escritorio-' || m.id, 'body', m.body)
       from docs.models m
       where m.org_id = p.org_id and m.document = 'peticao' and m.is_default
         and (m.proceeding_kind is null or m.proceeding_kind = l.kind)
         and (m.area_id is null or m.area_id = c.area_id)
         and (m.module_key is null or m.module_key = c.module_key)
       order by m.area_id is null, m.module_key is null, m.proceeding_kind is null
       limit 1),
      (select jsonb_build_object('ref', 'plataforma-' || r.id, 'body', r.body)
       from ref.models r
       where r.document = 'peticao' and r.retired_at is null and r.is_default and r.module_key = c.module_key
         and (r.proceeding_kind is null or r.proceeding_kind = l.kind)
       order by r.proceeding_kind is null
       limit 1)),
    'library', coalesce((
      select jsonb_agg(x.v) from (
        select jsonb_build_object('key', s.key, 'citation', s.citation, 'title', s.title, 'quote', s.quote) as v
        from docs.legal_sources s where s.org_id = p.org_id and s.retired_at is null
        union all
        select jsonb_build_object('key', r.key, 'citation', r.citation, 'title', r.title, 'quote', r.quote)
        from ref.legal_sources r
        where r.retired_at is null and (r.module_key is null or r.module_key = c.module_key)
          and not exists (select 1 from docs.legal_sources s
                          where s.org_id = p.org_id and s.key = r.key and s.retired_at is null)) x), '[]'::jsonb),
    'names', coalesce((select jsonb_agg(pe.full_name) from cases.parties pa join core.people pe on pe.id = pa.person_id
                       where pa.case_id = c.id), '[]'::jsonb))
  from lawsuits.pieces p
  join lawsuits.lawsuits l on l.id = p.lawsuit_id
  join cases.cases c on c.id = p.case_id
  where p.id = p_piece and p.status = 'writing'
$$;
