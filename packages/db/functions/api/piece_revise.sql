-- A lawyer asks OneJur for a new version of a piece, saying what to change (parity IA-037): the piece is written again
-- from its current text and the request; the version they asked about stays. Also a piece that failed or was given
-- up, asked again; one a lawyer had sent ready and that did not serve is then OneJur's to write again (2026-12-17).
create or replace function api.piece_revise(p_piece uuid, p_note text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.piece_writer();
  p lawsuits.pieces;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into p from lawsuits.pieces x where x.id = p_piece and x.org_id = firm for update;
  if not found then
    raise exception 'piece_not_found' using errcode = 'P0002';
  end if;
  if p.status not in ('review', 'failed', 'approved', 'discarded') or p.file_id is not null then
    raise exception 'piece_not_revisable' using errcode = '22023';
  end if;
  -- A version asked again needs what to change, but a piece that failed or was given up is simply written again.
  if p.version > 0 and p.status in ('review', 'approved') and (v_note is null or char_length(v_note) < 3) then
    raise exception 'piece_note' using errcode = '22023';
  end if;
  update lawsuits.pieces
  set status = 'writing', failure = null, discarded_reason = null, discarded_by = null,
      revise_note = case when p.version > 0 and v_note is not null then left(v_note, 2000) end,
      approved_version = null, approved_hash = null, approved_at = null, approved_by = null,
      approved_alone = false, source_file_id = null, sent_by = null, sent_at = null, updated_at = now()
  where id = p.id;
  perform private.attention_close('lawsuits.piece_review', firm, 'piece', p.id::text);
  perform private.enqueue('lawsuits.piece_write', p.id::text, firm);
  perform private.record_audit('lawsuits.piece_revised', firm, 'piece', p.id::text, '{}'::jsonb);
  perform private.enqueue('cases.state', p.case_id::text, firm);
end
$$;
