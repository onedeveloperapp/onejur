-- An acceptance is never rewritten (parity ID-067): it may be revoked, once, and lose its firm when the firm goes.
create or replace function private.consent_acceptance_guard() returns trigger
language plpgsql
as $$
begin
  if new.id <> old.id or new.term_id <> old.term_id or new.user_id <> old.user_id or new.context <> old.context
     or new.accepted_at <> old.accepted_at
     or (new.org_id is not null and new.org_id is distinct from old.org_id)
     or (old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at) then
    raise exception 'consent_history_immutable' using errcode = '42501';
  end if;
  return new;
end
$$;
