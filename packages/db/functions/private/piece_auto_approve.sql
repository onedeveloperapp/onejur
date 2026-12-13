-- OneJur approves a petition by itself (parity IA-034, IA-044): only a piece waiting for review whose current version
-- the gate lets through, where the firm lets OneJur approve the text (piece_text) and the client confirmed its facts
-- (or the firm waived the check); on that version and hash; its issue asked. Returns whether it approved.
create or replace function private.piece_auto_approve(p_piece uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p lawsuits.pieces;
  v lawsuits.piece_versions;
begin
  select * into p from lawsuits.pieces x where x.id = p_piece and x.status = 'review' for update;
  if not found then
    return false;
  end if;
  select * into v from lawsuits.piece_versions z where z.piece_id = p.id and z.number = p.version;
  if v.number is null or jsonb_array_length(v.reading -> 'blockers') > 0
     or (select m.mode from private.autonomy_mode(p.org_id, 'piece_text') m) <> 'auto'
     or not private.piece_facts_ok(p.id, v.number) then
    return false;
  end if;
  update lawsuits.pieces
  set status = 'approved', approved_version = v.number, approved_hash = v.hash, approved_at = now(), approved_by = null,
      approved_alone = true, issue_missing = null, updated_at = now()
  where id = p.id;
  perform private.record_work('lawsuits.piece_approved', p.org_id, p.case_id, 'piece', p.id::text);
  perform private.attention_close('lawsuits.piece_review', p.org_id, 'piece', p.id::text);
  perform private.enqueue('lawsuits.piece_issue', p.id::text, p.org_id);
  perform private.record_event('case', p.case_id::text, p.org_id, 'case.piece_approved',
    jsonb_build_object('version', v.number, 'alone', true));
  perform private.enqueue('cases.state', p.case_id::text, p.org_id);
  return true;
end
$$;
