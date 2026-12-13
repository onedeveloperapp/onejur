-- A sócio or an advogado gives up a piece, saying why (parity IA-046): its versions stay to be read, what waited for it
-- closes, and it is written again only when a person asks. Never an issued piece: its PDF is the firm's document.
create or replace function api.piece_discard(p_piece uuid, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.piece_writer();
  p lawsuits.pieces;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  select * into p from lawsuits.pieces x where x.id = p_piece and x.org_id = firm for update;
  if not found then
    raise exception 'piece_not_found' using errcode = 'P0002';
  end if;
  if p.status in ('issued', 'discarded') then
    raise exception 'piece_not_discardable' using errcode = '22023';
  end if;
  if char_length(v_reason) not between 4 and 500 then
    raise exception 'discard_reason' using errcode = '22023';
  end if;
  update lawsuits.pieces
  set status = 'discarded', discarded_reason = v_reason, discarded_by = auth.uid(), revise_note = null, failure = null,
      approved_version = null, approved_hash = null, approved_at = null, approved_by = null, approved_alone = false,
      issue_missing = null, updated_at = now()
  where id = p.id;
  perform private.attention_close('lawsuits.piece_review', firm, 'piece', p.id::text);
  perform private.record_audit('lawsuits.piece_discarded', firm, 'piece', p.id::text, '{}'::jsonb);
  perform private.record_event('case', p.case_id::text, firm, 'case.piece_discarded', '{}'::jsonb);
  perform private.enqueue('cases.state', p.case_id::text, firm);
end
$$;
