-- Turns the person's own weekly summary on or off in their settings (parity TR-080), for who decides for the firm at
-- aal2, never in a support visit; on the record.
create or replace function api.weekly_digest_set(p_on boolean) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if auth.uid() is null or private.firm() is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if not private.decides() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into core.person_settings (user_id, weekly_digest) values (auth.uid(), coalesce(p_on, true))
  on conflict (user_id) do update set weekly_digest = excluded.weekly_digest, updated_at = now();
  perform private.record_audit('core.weekly_digest_set', private.firm(), 'person', auth.uid()::text,
    jsonb_build_object('on', coalesce(p_on, true)));
end
$$;
