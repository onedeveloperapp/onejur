-- The person makes their calendar link, or a new one (parity TR-045): the one before stops answering at once, and the
-- new token comes back this once; only its hash is kept (core.access_links, purpose agenda_ics). On the record, never
-- the token. Never in a support visit.
create or replace function api.agenda_link_start() returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  me text := auth.uid()::text;
  v_token text;
  v_renewed boolean;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  update core.access_links set revoked_at = now()
  where purpose = 'agenda_ics' and subject_type = 'person' and subject_id = me and revoked_at is null;
  v_renewed := found;
  v_token := private.access_link_create('agenda_ics', firm, 'person', me, null);
  perform private.record_audit('core.agenda_link_made', firm, 'person', me, jsonb_build_object('renewed', v_renewed));
  return v_token;
end
$$;
