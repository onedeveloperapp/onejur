-- A fee contract model that comes, changes, becomes the default or leaves has OneJur read the firm's fee terms again
-- from the contract now in force (parity FI-042), in the transaction of that act; private.fee_terms_read_due decides.
-- A model that leaves with its firm asks nothing.
create or replace function private.models_fee_reading() returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_org uuid := case when tg_op = 'DELETE' then old.org_id else new.org_id end;
begin
  if ((tg_op <> 'DELETE' and new.document = 'contrato') or (tg_op <> 'INSERT' and old.document = 'contrato'))
     and exists (select 1 from core.firms f where f.id = v_org) then
    perform private.fee_terms_read_due(v_org, auth.uid());
  end if;
  return null;
end
$$;
