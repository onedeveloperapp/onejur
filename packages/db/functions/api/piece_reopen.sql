-- A sócio or an advogado reopens an approval whose PDF did not go out yet (parity IA-046): the piece waits for review
-- again on the same version, the issue asked no more; once issued, a piece is the firm's document and is not reopened.
create or replace function api.piece_reopen(p_piece uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.piece_writer();
  p lawsuits.pieces;
begin
  select * into p from lawsuits.pieces x where x.id = p_piece and x.org_id = firm for update;
  if not found then
    raise exception 'piece_not_found' using errcode = 'P0002';
  end if;
  if p.status <> 'approved' or p.file_id is not null then
    raise exception 'piece_not_reopenable' using errcode = '22023';
  end if;
  update lawsuits.pieces
  set status = 'review', approved_version = null, approved_hash = null, approved_at = null, approved_by = null,
      approved_alone = false, issue_missing = null, updated_at = now()
  where id = p.id;
  perform private.attention_open('lawsuits.piece_review', firm, 'piece', p.id::text, p.case_id);
  perform private.record_audit('lawsuits.piece_reopened', firm, 'piece', p.id::text, '{}'::jsonb);
  perform private.record_event('case', p.case_id::text, firm, 'case.piece_reopened', '{}'::jsonb);
  perform private.enqueue('cases.state', p.case_id::text, firm);
end
$$;
