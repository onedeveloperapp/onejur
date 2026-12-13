-- A piece of a planned lawsuit starts being written (parity IA-032): its row, writing, and the job that writes it.
-- Once per lawsuit and kind: a piece that exists answers itself. On the case's timeline. Returns the piece.
create or replace function private.piece_start(p_lawsuit uuid, p_by uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  l lawsuits.lawsuits;
  v_id uuid;
begin
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit for update;
  if not found then
    return null;
  end if;
  select p.id into v_id from lawsuits.pieces p where p.lawsuit_id = l.id and p.kind = 'peticao';
  if v_id is not null then
    return v_id;
  end if;
  insert into lawsuits.pieces (org_id, case_id, lawsuit_id, kind, status, requested_by)
  values (l.org_id, l.case_id, l.id, 'peticao', 'writing', p_by)
  returning id into v_id;
  perform private.enqueue('lawsuits.piece_write', v_id::text, l.org_id);
  perform private.record_event('case', l.case_id::text, l.org_id, 'case.piece_started', '{}'::jsonb);
  perform private.enqueue('cases.state', l.case_id::text, l.org_id);
  return v_id;
end
$$;
