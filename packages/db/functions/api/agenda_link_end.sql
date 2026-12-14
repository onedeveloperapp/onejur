-- The person ends their calendar link (parity TR-045): it stops answering at once. On the record.
create or replace function api.agenda_link_end() returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  me text := auth.uid()::text;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  update core.access_links set revoked_at = now()
  where purpose = 'agenda_ics' and subject_type = 'person' and subject_id = me and revoked_at is null;
  if found then
    perform private.record_audit('core.agenda_link_ended', firm, 'person', me);
  end if;
end
$$;
