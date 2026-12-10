-- What "Perfil" shows of the person (parity ID-039): their name, WhatsApp, time zone and whether the platform's news
-- reach them by e-mail, read under the policies of whoever reads; the defaults until the person sets anything. The
-- e-mail comes from the session.
create or replace function api.my_profile()
returns table (display_name text, whatsapp text, time_zone text, news_by_email boolean)
language sql stable
as $$
  select p.display_name, s.whatsapp, coalesce(s.time_zone, 'America/Sao_Paulo'), coalesce(s.news_by_email, true)
  from core.profiles p
  left join core.person_settings s on s.user_id = p.id
  where p.id = (select auth.uid())
$$;
