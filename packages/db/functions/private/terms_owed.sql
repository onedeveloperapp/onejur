-- Whether a person still owes the acceptance of a legal text in force (parity ID-A01; D9): one that is asked, with no
-- acceptance of theirs of that very version. With none published, nothing is owed.
create or replace function private.terms_owed(p_user uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from core.consent_terms t
    join ref.consent_kinds k on k.key = t.key and k.asked
    where t.retired_at is null
      and not exists (
        select 1 from core.consent_acceptances a
        where a.term_id = t.id and a.user_id = p_user and a.revoked_at is null))
$$;
