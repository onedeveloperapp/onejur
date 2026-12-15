-- What "Perfil" shows of the person (parity ID-039): their name, their photo in the firm with the state of its file
-- (reserved while its measure runs, stored, or rejected with why), WhatsApp, time zone and whether the platform's news
-- reach them by e-mail, whether the urgent lines of their bell reach their WhatsApp too (2026-12-15), read under the policies of whoever reads; the defaults until the person sets anything; and the
-- address they sign in with, with the one waiting to be confirmed.
drop function if exists api.my_profile();
create function api.my_profile()
returns table (
  display_name text,
  whatsapp text,
  time_zone text,
  news_by_email boolean,
  team_whatsapp boolean,
  photo_file_id uuid,
  photo_state text,
  photo_reason text,
  email text,
  email_pending text
)
language sql stable
as $$
  select p.display_name, s.whatsapp, coalesce(s.time_zone, 'America/Sao_Paulo'), coalesce(s.news_by_email, true),
    coalesce(s.team_whatsapp, true), m.photo_file_id, f.state, f.rejected_reason, l.email, l.email_pending
  from core.profiles p
  left join core.person_settings s on s.user_id = p.id
  left join core.memberships m on m.user_id = p.id
  left join docs.files f on f.id = m.photo_file_id
  left join private.my_login() l on true
  where p.id = (select auth.uid())
$$;
