-- The legal texts a person accepts to use OneJur, in force today (parity ID-A01): what the sign-up and the page of the
-- acceptance show. accepted says whether whoever reads already accepted that version. Public words, read by anyone.
create or replace function api.terms_asked()
returns table (id uuid, key text, name text, version int, title text, body text, accepted boolean)
language sql stable security definer set search_path = ''
as $$
  select t.id, t.key, k.name, t.version, t.title, t.body,
         exists (select 1 from core.consent_acceptances a
                 where a.term_id = t.id and a.user_id = auth.uid() and a.revoked_at is null)
  from core.consent_terms t
  join ref.consent_kinds k on k.key = t.key and k.asked
  where t.retired_at is null
  order by k.position
$$;
