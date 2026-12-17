-- A person says what changes in a written piece (parity MK-045): OneJur rewrites it, checks it again and takes it back
-- to the lawyer; an approval is voided, and the art's rounds start again (0399). On the record with where it was and
-- whether it was approved, never the words asked.
create or replace function api.content_piece_change(p_piece uuid, p_note text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.content_actor();
  p mkt.content_pieces;
  v_note text := nullif(btrim(regexp_replace(coalesce(p_note, ''), '[[:cntrl:]]+', ' ', 'g')), '');
begin
  if v_note is null or char_length(v_note) not between 3 and 1000 then
    raise exception 'note_invalid' using errcode = '22023';
  end if;
  select * into p from mkt.content_pieces x where x.id = p_piece and x.org_id = firm for update;
  if not found then
    raise exception 'piece_not_found' using errcode = 'P0002';
  end if;
  if p.status not in ('em_fila', 'produzindo', 'em_validacao', 'aguardando') or p.written_at is null then
    raise exception 'piece_not_written' using errcode = '22023';
  end if;
  update mkt.content_pieces
  set status = 'em_fila', work = 'rewrite', work_at = now(), work_failed_at = null, change_note = v_note,
      change_by = auth.uid(), change_at = now(), shorten = null, art_rounds = 0, approved_by = null,
      approved_at = null, approved_hash = null, approved_art_version = null, updated_at = now()
  where id = p.id;
  perform private.art_drop_asked(p.id);
  perform private.record_audit('mkt.content_change_requested', firm, 'content_piece', p.id::text,
    jsonb_build_object('from', p.status, 'was_approved', p.approved_at is not null, 'art_rounds', p.art_rounds));
  perform private.content_attention(firm);
  perform private.enqueue('mkt.content_rewrite', p.id::text, firm);
end
$$;
