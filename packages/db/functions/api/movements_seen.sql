-- A person says they saw a lawsuit's new movements (parity TB-061): the count of the unseen goes back to none.
create or replace function api.movements_seen(p_lawsuit uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  n int;
begin
  update lawsuits.movements set seen_at = now(), seen_by = auth.uid()
  where lawsuit_id = p_lawsuit and org_id = firm and seen_at is null;
  get diagnostics n = row_count;
  return n;
end
$$;
