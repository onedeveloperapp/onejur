-- An approved piece issued on the firm's paper (parity IA-039), its PDF stored and measured; or what the lawsuit lacked
-- for its marks (the comarca, the opposing party, a claimant's CPF or address, a lawyer), which waits for the firm on
-- the case. Only an approved piece not issued yet. Returns the state it reached.
create or replace function worker.piece_issued(p_piece uuid, p_file uuid, p_missing text[]) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p lawsuits.pieces;
begin
  select * into p from lawsuits.pieces x where x.id = p_piece and x.status = 'approved' and x.file_id is null for update;
  if not found then
    return 'nothing';
  end if;
  if cardinality(coalesce(p_missing, '{}')) > 0 then
    update lawsuits.pieces set issue_missing = p_missing, updated_at = now() where id = p.id;
    perform private.attention_open('lawsuits.piece_review', p.org_id, 'piece', p.id::text, p.case_id);
    perform private.enqueue('cases.state', p.case_id::text, p.org_id);
    return 'missing';
  end if;
  if not exists (select 1 from docs.files f where f.id = p_file and f.org_id = p.org_id and f.state = 'stored') then
    raise exception 'file_not_stored' using errcode = '22023';
  end if;
  update lawsuits.pieces set status = 'issued', file_id = p_file, issued_at = now(), issue_missing = null,
    updated_at = now()
  where id = p.id;
  perform private.attention_close('lawsuits.piece_review', p.org_id, 'piece', p.id::text);
  perform private.record_event('case', p.case_id::text, p.org_id, 'case.piece_issued', '{}'::jsonb);
  perform private.record_audit('lawsuits.piece_issued', p.org_id, 'piece', p.id::text, '{}'::jsonb);
  -- The filing package follows the issued petition where the firm lets OneJur ask it (request_package; TB-072).
  if (select m.mode from private.autonomy_mode(p.org_id, 'request_package') m) = 'auto' then
    perform private.package_start(p.lawsuit_id, true);
  end if;
  perform private.enqueue('cases.state', p.case_id::text, p.org_id);
  return 'issued';
end
$$;
