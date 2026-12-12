-- A person gives up a batch none of whose cases was opened (parity CA-086): it goes with its lines, the clients' data
-- with them, and that is on the trail.
create or replace function api.import_discard(p_batch uuid)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b ops.import_batches := private.import_batch_writer(p_batch);
  v_lines int;
begin
  if b.state <> 'received' then
    raise exception 'batch_not_open' using errcode = '22023';
  end if;
  select count(*) into v_lines from ops.import_rows r where r.batch_id = b.id;
  delete from ops.import_batches where id = b.id;
  perform private.attention_close('cases.import_half', b.org_id, 'import_batch', b.id::text);
  perform private.record_audit('cases.import_discarded', b.org_id, 'import_batch', b.id::text,
    jsonb_build_object('lines', v_lines));
  return 'discarded';
end
$$;
