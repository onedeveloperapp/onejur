-- The pieces of a case (parity IA-050), for a person of the firm at aal2: each with its lawsuit, where it stands, the
-- model it was written from, its current version (text, author, what the AI asked to check, its reading and hash), who
-- approved which version, what the issue lacked, its PDF, who sent it ready and whether its lawsuit takes another;
-- the lawsuits that have no piece yet; each lawsuit's attachments a lawyer sent, in their order, with the state of
-- their file; and whether the reader may act (a sócio or an advogado). Null for no case.
create or replace function api.case_pieces(p_case uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'can_write', private.firm_function() in ('socio', 'advogado')
                 and current_setting('app.visit', true) is distinct from 'on',
    'pieces', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', p.id, 'lawsuit_id', p.lawsuit_id, 'kind', p.kind, 'status', p.status, 'model_ref', p.model_ref,
          'version', p.version, 'revise_note', p.revise_note, 'failure', p.failure,
          'discarded_reason', p.discarded_reason,
          -- What the version left to complete was asked of the client, and they still owe an answer (IA-043).
          'asked_client', p.asked_version = p.version and exists (
            select 1 from cases.answers a where a.case_id = p.case_id and a.code like 'peca\_%' and a.answer is null),
          'discarded_by', (select pr.display_name from core.profiles pr where pr.id = p.discarded_by),
          'approved_version', p.approved_version, 'approved_at', p.approved_at,
          'approved_by', (select pr.display_name from core.profiles pr where pr.id = p.approved_by),
          'approved_alone', p.approved_alone, 'issue_missing', p.issue_missing, 'file_id', p.file_id,
          'issued_at', p.issued_at, 'updated_at', p.updated_at,
          -- The petition a lawyer sent ready (2026-12-17): who and when; and whether its lawsuit still takes another.
          'sent_at', p.sent_at,
          'sent_by', (select pr.display_name from core.profiles pr where pr.id = p.sent_by),
          'may_send', exists (select 1 from lawsuits.lawsuits l where l.id = p.lawsuit_id and l.status = 'planned')
                      and not exists (select 1 from filing.submissions s where s.lawsuit_id = p.lawsuit_id
                                      and s.state in ('reserved', 'sending', 'unknown', 'filed')),
          'attachments', (select coalesce(jsonb_agg(jsonb_build_object(
                          'id', a.id, 'label', a.label, 'state', f.state, 'pages', f.pages, 'mime', f.mime,
                          'reason', f.rejected_reason, 'name', f.name, 'bucket', f.bucket, 'path', f.path)
                          order by a.position), '[]'::jsonb)
                        from lawsuits.attachments a join docs.files f on f.id = a.file_id
                        where a.lawsuit_id = p.lawsuit_id),
          'facts', (select jsonb_build_object('status', f.status, 'version', f.version, 'body', f.body,
                                              'client_note', f.client_note, 'answered_at', f.answered_at,
                                              'ready_at', f.ready_at, 'waived_reason', f.waived_reason,
                                              'waived_by', (select pr.display_name from core.profiles pr
                                                            where pr.id = f.waived_by))
                    from lawsuits.piece_facts f where f.piece_id = p.id),
          'file', (select jsonb_build_object('name', f.name, 'bucket', f.bucket, 'path', f.path)
                   from docs.files f where f.id = p.file_id and f.state = 'stored'),
          'current', (select jsonb_build_object('number', v.number, 'body', v.body, 'author', v.author, 'note', v.note,
                                                'notes', v.notes, 'reading', v.reading, 'hash', v.hash,
                                                'assumed', case when v.assumed is not null then jsonb_build_object(
                                                  'keys', v.assumed -> 'keys', 'at', v.assumed -> 'at',
                                                  'by', (select pr.display_name from core.profiles pr
                                                         where pr.id = (v.assumed ->> 'by')::uuid)) end,
                                                'created_at', v.created_at,
                                                'created_by', (select pr.display_name from core.profiles pr
                                                               where pr.id = v.created_by))
                      from lawsuits.piece_versions v where v.piece_id = p.id and v.number = p.version))
        order by p.created_at)
      from lawsuits.pieces p where p.case_id = c.id), '[]'::jsonb),
    'unstarted', coalesce((
      select jsonb_agg(jsonb_build_object('lawsuit_id', l.id, 'confirmed', l.confirmed_at is not null,
                                          'opponent', l.opponent_name is not null,
                                          'may_send', not exists (
                                            select 1 from filing.submissions s where s.lawsuit_id = l.id
                                            and s.state in ('reserved', 'sending', 'unknown', 'filed')),
                                          'attachments', (select coalesce(jsonb_agg(jsonb_build_object(
                          'id', a.id, 'label', a.label, 'state', f.state, 'pages', f.pages, 'mime', f.mime,
                          'reason', f.rejected_reason, 'name', f.name, 'bucket', f.bucket, 'path', f.path)
                          order by a.position), '[]'::jsonb)
                        from lawsuits.attachments a join docs.files f on f.id = a.file_id
                        where a.lawsuit_id = l.id)))
      from lawsuits.lawsuits l
      where l.case_id = c.id and l.status = 'planned'
        and not exists (select 1 from lawsuits.pieces p where p.lawsuit_id = l.id)), '[]'::jsonb))
  from cases.cases c
  where c.id = p_case and c.org_id = private.firm() and auth.uid() is not null and private.aal_ok()
$$;
