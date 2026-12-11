-- Writes a person's acceptance of legal texts (parity ID-067): only of the ones in force among the ids given, once per
-- version, with where it was given. Answers how many it wrote. The doors that call it know who the person is.
create or replace function private.accept_terms(p_user uuid, p_terms uuid[], p_context text) returns int
language sql volatile security definer set search_path = ''
as $$
  with written as (
    insert into core.consent_acceptances (term_id, user_id, org_id, context)
    select t.id, p_user, (select m.org_id from core.memberships m where m.user_id = p_user), p_context
    from core.consent_terms t
    where t.id = any (coalesce(p_terms, '{}')) and t.retired_at is null
    on conflict (term_id, user_id) where revoked_at is null do nothing
    returning 1
  )
  select count(*)::int from written
$$;
