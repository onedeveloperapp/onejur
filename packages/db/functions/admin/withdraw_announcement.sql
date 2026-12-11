-- The operator takes a notice off every page (parity OP-027). Returns withdrawn or unchanged. Audited.
create or replace function admin.withdraw_announcement(p_announcement uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  update msg.announcements a set withdrawn_at = now(), withdrawn_by = auth.uid()
  where a.id = p_announcement and a.withdrawn_at is null;
  if not found then
    return 'unchanged';
  end if;
  perform private.record_audit('admin.announcement_withdrawn', null, 'announcement', p_announcement::text, '{}'::jsonb);
  return 'withdrawn';
end
$$;
