-- A lawyer asks OneJur to write the petition of a planned lawsuit (parity IA-032), where the firm asked a person to
-- start it (start_piece) or before OneJur would: once per lawsuit. Returns the piece.
create or replace function api.piece_request(p_lawsuit uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.piece_writer();
  v_id uuid;
begin
  if not exists (select 1 from lawsuits.lawsuits l where l.id = p_lawsuit and l.org_id = firm and l.status = 'planned')
  then
    raise exception 'lawsuit_not_found' using errcode = 'P0002';
  end if;
  v_id := private.piece_start(p_lawsuit, auth.uid());
  perform private.record_audit('lawsuits.piece_requested', firm, 'piece', v_id::text, '{}'::jsonb);
  return v_id;
end
$$;
