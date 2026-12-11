-- A legal text is frozen once published; an acceptance is only revoked; both the acceptances and the money keep the
-- picture of a row before each change (parity ID-066, ID-067).
create or replace trigger consent_terms_guard before update on core.consent_terms
  for each row execute function private.consent_term_guard();
create or replace trigger consent_acceptances_guard before update on core.consent_acceptances
  for each row execute function private.consent_acceptance_guard();
create or replace trigger consent_acceptances_versions after update on core.consent_acceptances
  for each row execute function private.record_version();
create or replace trigger subscriptions_versions after update on billing.subscriptions
  for each row execute function private.record_version();
create or replace trigger invoices_versions after update on billing.invoices
  for each row execute function private.record_version();
