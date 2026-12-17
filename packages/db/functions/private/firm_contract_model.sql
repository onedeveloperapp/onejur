-- The firm's fee contract OneJur reads the fee terms from (parity FI-042): its default model of the contract, the
-- general one first, else one of a module the firm has, the latest written; with its name, its text and the hash of
-- that text, which says whether a reading is of the contract as it is now. Null when the firm has none.
create or replace function private.firm_contract_model(p_org uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', m.id, 'name', m.name, 'body', m.body, 'hash', md5(m.body))
  from docs.models m
  where m.org_id = p_org and m.document = 'contrato' and m.is_default and m.area_id is null
    and (m.module_key is null
         or exists (select 1 from core.firm_modules f where f.org_id = p_org and f.module_key = m.module_key))
  order by m.module_key is not null, m.updated_at desc, m.id
  limit 1
$$;
