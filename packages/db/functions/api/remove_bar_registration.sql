-- The person removes one of their registrations at the bar (parity ID-020). On the record; the team's mark moves.
create or replace function api.remove_bar_registration(p_registration uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  gone core.bar_registrations;
begin
  if uid is null or not private.aal_ok() then
    raise exception 'no_session' using errcode = '42501';
  end if;
  delete from core.bar_registrations r where r.id = p_registration and r.user_id = uid returning * into gone;
  if gone.id is null then
    raise exception 'registration_not_found' using errcode = '22023';
  end if;
  perform private.record_audit('core.bar_registration_removed', private.firm(), 'bar_registration', gone.id::text,
    jsonb_build_object('uf', gone.uf, 'kind', gone.kind));
  perform private.mark_firm(private.firm(), 'equipe');
end
$$;
