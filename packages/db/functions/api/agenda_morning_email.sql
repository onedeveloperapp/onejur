-- The person stops or starts their own e-mail of the morning (parity TR-044), on the Agenda; on the record. Never in a
-- support visit.
create or replace function api.agenda_morning_email(p_on boolean) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  insert into core.person_settings (user_id, morning_email) values (auth.uid(), coalesce(p_on, true))
  on conflict (user_id) do update set morning_email = excluded.morning_email, updated_at = now();
  perform private.record_audit('core.morning_email_set', firm, 'person', auth.uid()::text,
    jsonb_build_object('on', coalesce(p_on, true)));
end
$$;
