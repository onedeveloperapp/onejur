-- What the card "Dados de teste" reads (parity ID-046), for a person of a firm at aal2: whether the operator marked the
-- firm as a test firm, whether whoever reads decides for it, and how many rows of its work a test would erase, by
-- topic. Nothing for a firm that is no test firm but the mark.
drop function if exists api.test_data_view();
create or replace function api.test_data_view()
returns table (is_test boolean, decides boolean, counts jsonb)
language sql stable security definer set search_path = ''
as $$
  select e.test_since is not null,
         private.decides(),
         case when e.test_since is not null then private.test_data_counts(e.org_id) else '{}'::jsonb end
  from core.firm_entitlements e
  where e.org_id = private.firm() and private.aal_ok()
$$;
