-- The operator deletes a contact with the reason (parity SP-030; LGPD: the visitor asked, or it is no contact): the row
-- goes, the trail keeps who, when and why, never what the visitor wrote.
create or replace function admin.site_lead_delete(p_lead uuid, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if char_length(v_reason) not between 4 and 300 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  delete from pub.leads where id = p_lead;
  if not found then
    raise exception 'lead_not_found' using errcode = 'P0002';
  end if;
  perform private.record_audit('admin.site_lead_deleted', null, 'lead', p_lead::text,
    jsonb_build_object('reason', v_reason));
end
$$;
