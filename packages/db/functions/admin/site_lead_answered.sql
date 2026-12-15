-- The operator marks a contact as answered, or back to waiting (parity SP-030); on the record.
create or replace function admin.site_lead_answered(p_lead uuid, p_answered boolean) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  update pub.leads
  set state = case when p_answered then 'answered' else 'new' end,
      answered_at = case when p_answered then now() end, answered_by = case when p_answered then auth.uid() end
  where id = p_lead;
  if not found then
    raise exception 'lead_not_found' using errcode = 'P0002';
  end if;
  perform private.record_audit('admin.site_lead_answered', null, 'lead', p_lead::text,
    jsonb_build_object('answered', p_answered));
end
$$;
