-- A legal text is frozen once published (parity ID-067; ONE's guard_consent_term_text): the one change it takes is
-- leaving force, once, when a new version takes its place (and losing the name of who published it, when that
-- person's account goes).
create or replace function private.consent_term_guard() returns trigger
language plpgsql
as $$
begin
  if new.id <> old.id or new.key <> old.key or new.locale <> old.locale or new.version <> old.version
     or new.title <> old.title or new.body <> old.body or new.published_at <> old.published_at
     or (old.retired_at is not null and new.retired_at is distinct from old.retired_at)
     or (new.published_by is not null and new.published_by is distinct from old.published_by) then
    raise exception 'consent_term_immutable' using errcode = '42501';
  end if;
  return new;
end
$$;
