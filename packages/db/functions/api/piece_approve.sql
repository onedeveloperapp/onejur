-- A lawyer approves a piece (parity IA-034, IA-038), once, on the version and the hash they read: never one the gate
-- holds (a source the library does not answer for, something left to complete, a mark of a person or one the kind
-- does not take), never a version that is no longer the current one. Its issue on the firm's paper is asked.
create or replace function api.piece_approve(p_piece uuid, p_version int, p_hash text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.piece_writer();
  p lawsuits.pieces;
  v lawsuits.piece_versions;
begin
  select * into p from lawsuits.pieces x where x.id = p_piece and x.org_id = firm for update;
  if not found then
    raise exception 'piece_not_found' using errcode = 'P0002';
  end if;
  if p.status <> 'review' then
    raise exception 'piece_not_in_review' using errcode = '22023';
  end if;
  select * into v from lawsuits.piece_versions z where z.piece_id = p.id and z.number = p.version;
  if v.number is distinct from p_version or v.hash is distinct from p_hash then
    raise exception 'piece_version_changed' using errcode = '22023';
  end if;
  if jsonb_array_length(v.reading -> 'blockers') > 0 then
    raise exception 'piece_blocked' using errcode = '22023';
  end if;
  update lawsuits.pieces
  set status = 'approved', approved_version = v.number, approved_hash = v.hash, approved_at = now(),
      approved_by = auth.uid(), approved_alone = false, issue_missing = null, updated_at = now()
  where id = p.id;
  perform private.attention_close('lawsuits.piece_review', firm, 'piece', p.id::text);
  perform private.enqueue('lawsuits.piece_issue', p.id::text, firm);
  perform private.record_audit('lawsuits.piece_approved', firm, 'piece', p.id::text,
    jsonb_build_object('version', v.number));
  perform private.record_event('case', p.case_id::text, firm, 'case.piece_approved',
    jsonb_build_object('version', v.number));
  perform private.enqueue('cases.state', p.case_id::text, firm);
end
$$;
