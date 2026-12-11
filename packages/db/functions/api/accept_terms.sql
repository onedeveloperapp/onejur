-- The person accepts the legal texts in force, by the version they read (parity ID-A01; D9). A version that left force
-- while they read is not accepted, so the page shows the new one. In a support visit the transaction is read only,
-- and the operator never consents for the person. Answers whether something is still owed.
create or replace function api.accept_terms(p_terms uuid[]) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  wrote int;
begin
  if uid is null or not private.aal_ok() then
    raise exception 'no_session' using errcode = '42501';
  end if;
  wrote := private.accept_terms(uid, p_terms, 'entrada');
  if wrote > 0 then
    perform private.record_audit('core.terms_accepted', (select m.org_id from core.memberships m where m.user_id = uid),
      'profile', uid::text, jsonb_build_object('count', wrote));
  end if;
  return private.terms_owed(uid);
end
$$;
