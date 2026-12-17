-- The bytes of a petition a lawyer sent ready reached their address (the user, 2026-12-17): the worker measures them,
-- and OneJur makes them the petition's PDF (lawsuits.piece_receive), which the filing package takes as it takes
-- OneJur's own. The lawsuit's piece is that petition from now on: a piece OneJur was writing or a lawyer was reading
-- stops (its versions stay to be read), an approval of an older version or an issued PDF goes, and what OneJur asked the
-- client about its own text (the facts to check and what it left to complete, still unanswered) is asked no more. Only
-- the sócio or advogado who reserved the file, for a planned lawsuit with no filing under way; a second call answers the
-- state the piece has. On the record and on the case's timeline. Returns receiving.
create or replace function api.piece_send_finish(p_lawsuit uuid, p_file uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.piece_writer();
  l lawsuits.lawsuits;
  f docs.files;
  p lawsuits.pieces;
begin
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit and x.org_id = firm for update;
  if not found then
    raise exception 'lawsuit_not_found' using errcode = 'P0002';
  end if;
  select * into f from docs.files x
  where x.id = p_file and x.org_id = firm and x.purpose = 'petition_source' and x.uploaded_by = auth.uid()
  for update;
  if not found then
    raise exception 'file_not_found' using errcode = 'P0002';
  end if;
  select * into p from lawsuits.pieces x where x.lawsuit_id = l.id and x.kind = 'peticao' for update;
  if found and p.source_file_id = f.id then
    return p.status;
  end if;
  if l.status <> 'planned' then
    raise exception 'lawsuit_not_planned' using errcode = '22023';
  end if;
  if exists (select 1 from filing.submissions s where s.lawsuit_id = l.id
             and s.state in ('reserved', 'sending', 'unknown', 'filed')) then
    raise exception 'piece_filing' using errcode = '22023';
  end if;
  if f.state = 'rejected' or (f.state = 'reserved' and f.reserved_until <= now()) then
    raise exception 'reservation_expired' using errcode = '22023';
  end if;
  if f.state = 'reserved' then
    update docs.files set finished_at = coalesce(finished_at, now()) where id = f.id;
    perform private.enqueue('docs.file_measure', f.id::text, f.org_id, '{}'::jsonb, now());
  end if;
  if p.id is null then
    insert into lawsuits.pieces (org_id, case_id, lawsuit_id, kind, status, requested_by, source_file_id, sent_by,
                                 sent_at)
    values (firm, l.case_id, l.id, 'peticao', 'receiving', auth.uid(), f.id, auth.uid(), now())
    returning * into p;
  else
    update lawsuits.pieces
    set status = 'receiving', source_file_id = f.id, sent_by = auth.uid(), sent_at = now(), failure = null,
        revise_note = null, discarded_reason = null, discarded_by = null, approved_version = null,
        approved_hash = null, approved_at = null, approved_by = null, approved_alone = false, issue_missing = null,
        file_id = null, issued_at = null, updated_at = now()
    where id = p.id;
  end if;
  perform private.attention_close('lawsuits.piece_review', firm, 'piece', p.id::text);
  -- What OneJur asked the client about its own text is no longer the petition's.
  delete from lawsuits.piece_facts x where x.piece_id = p.id and x.status in ('writing', 'ready', 'failed');
  delete from cases.answers a where a.case_id = l.case_id and a.code like 'peca\_%' and a.answer is null;
  perform private.record_audit('lawsuits.piece_sent', firm, 'piece', p.id::text,
    jsonb_build_object('mime', f.mime));
  perform private.record_event('case', l.case_id::text, firm, 'case.piece_sent', '{}'::jsonb);
  perform private.enqueue('lawsuits.piece_receive', p.id::text, firm);
  perform private.enqueue('cases.state', l.case_id::text, firm);
  return 'receiving';
end
$$;
