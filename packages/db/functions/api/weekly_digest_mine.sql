-- The weekly summary in the person's settings (parity TR-080), for who decides for the firm at aal2: whether it goes,
-- and last week's numbers as the e-mail says them (the week before the current one, in Brasília). Null for anybody
-- else: the card is not drawn.
create or replace function api.weekly_digest_mine() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when auth.uid() is null or private.firm() is null or not private.aal_ok() or not private.decides()
    then null else jsonb_build_object(
      'on', coalesce((select s.weekly_digest from core.person_settings s where s.user_id = auth.uid()), true),
      'facts', private.gestao_week_facts(private.firm(),
                 private.brasilia_today() - (extract(isodow from private.brasilia_today())::int - 1) - 7)) end
$$;
