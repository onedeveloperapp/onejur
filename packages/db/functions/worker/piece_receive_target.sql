-- What OneJur makes the petition's PDF from, for a petition a lawyer sent ready (2026-12-17): the file they sent, where
-- it is (its id, which the result names) and in what state (reserved while its measure is due, stored, rejected; none when it was forgotten), its type
-- and the largest a petition may be. Null when the piece is not receiving.
create or replace function worker.piece_receive_target(p_piece uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', p.org_id, 'case_id', p.case_id, 'source_file_id', p.source_file_id,
    'file_state', f.state, 'bucket', f.bucket, 'path', f.path, 'mime', f.mime,
    'max_bytes', (select r.max_bytes from ref.file_purposes r where r.purpose = 'issued'))
  from lawsuits.pieces p
  left join docs.files f on f.id = p.source_file_id and f.org_id = p.org_id
  where p.id = p_piece and p.status = 'receiving'
$$;
