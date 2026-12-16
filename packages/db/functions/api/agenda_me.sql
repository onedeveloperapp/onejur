-- What the Agenda knows of who looks at it (parity TR-040, TR-041, TR-044, TR-045): today in Brasília; the firm's
-- people, who are calendars too; whether this person reads the whole firm in their e-mail and link, whether their
-- e-mail of the morning goes and since when their calendar link exists (never the link itself, which is shown once);
-- whether they write deadlines and hearings (who signs or looks after deadlines, never in a support visit), with the
-- acts a deadline takes; whether the firm has its Conteúdo on (the calendar of its pieces is drawn only then); and the
-- items of today and the next two days, what their e-mail of the morning says.
create or replace function api.agenda_me() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  me uuid := auth.uid();
  today date := private.brasilia_today();
  writes boolean;
begin
  if me is null or firm is null or not private.aal_ok() then
    return null;
  end if;
  writes := private.firm_function() in ('socio', 'advogado', 'controladoria')
            and current_setting('app.visit', true) is distinct from 'on';
  return jsonb_build_object(
    'today', today,
    'me', jsonb_build_object(
      'id', me,
      'whole_firm', private.agenda_whole_firm(firm, me),
      'morning_email', coalesce((select s.morning_email from core.person_settings s where s.user_id = me), true),
      'link_at', (select max(l.created_at) from core.access_links l
                  where l.purpose = 'agenda_ics' and l.subject_type = 'person' and l.subject_id = me::text
                    and l.org_id = firm and l.revoked_at is null),
      'writes', coalesce(writes, false),
      'in_visit', current_setting('app.visit', true) is not distinct from 'on'),
    'team', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', coalesce(nullif(btrim(p.display_name), ''), ''))
               order by m.user_id = me desc, lower(coalesce(p.display_name, '')), m.user_id)
      from core.memberships m join core.profiles p on p.id = m.user_id
      where m.org_id = firm), '[]'::jsonb),
    'acts', case when writes then coalesce((
      select jsonb_agg(jsonb_build_object('slug', a.slug, 'name', a.name, 'days', a.days, 'counting', a.counting,
                                          'kinds', a.proceeding_kinds)
               order by a.position, a.name)
      from ref.deadline_acts a where a.active), '[]'::jsonb) else '[]'::jsonb end,
    'content_on', exists (select 1 from mkt.settings s where s.org_id = firm and s.content_since is not null),
    'morning', private.agenda_items(firm, today, today + 2, false));
end
$$;
