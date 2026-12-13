-- A sócio or an advogado waives the client's check of the petition's facts, saying why (parity IA-044): OneJur may then
-- approve the petition by itself where the firm lets it; the waiver stays for the piece, on the record.
create or replace function api.piece_facts_waive(p_piece uuid, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.piece_writer();
  p lawsuits.pieces;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  select * into p from lawsuits.pieces x where x.id = p_piece and x.org_id = firm;
  if not found then
    raise exception 'piece_not_found' using errcode = 'P0002';
  end if;
  if char_length(v_reason) not between 4 and 500 then
    raise exception 'waive_reason' using errcode = '22023';
  end if;
  insert into lawsuits.piece_facts (piece_id, org_id, case_id, version, status, waived_by, waived_reason)
  values (p.id, firm, p.case_id, p.version, 'waived', auth.uid(), v_reason)
  on conflict (piece_id) do update set status = 'waived', waived_by = auth.uid(), waived_reason = v_reason,
    body = null, ready_at = null, client_note = null, answered_at = null, failure = null, updated_at = now();
  perform private.record_audit('lawsuits.piece_facts_waived', firm, 'piece', p.id::text, '{}'::jsonb);
  perform private.piece_auto_approve(p.id);
  perform private.enqueue('cases.state', p.case_id::text, firm);
end
$$;
