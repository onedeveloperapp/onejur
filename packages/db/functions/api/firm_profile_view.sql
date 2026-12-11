-- What "Dados do escritório" shows (parity ID-021 to ID-023): the firm's name and where it is, what of it OneJur read
-- in the firm's papers and nobody confirmed yet, and whether whoever reads may change it (who manages the account). Read under the policies of whoever reads: a person of another firm,
-- or with the second factor due, reads nothing.
drop function if exists api.firm_profile_view();
create or replace function api.firm_profile_view()
returns table (
  name text,
  postal_code text,
  street text,
  number text,
  complement text,
  district text,
  city text,
  uf text,
  email text,
  society_uf text,
  society_number text,
  cnpj text,
  phone text,
  read_fields text[],
  read_source text,
  can_edit boolean
)
language sql stable
as $$
  select f.name, fp.postal_code, fp.street, fp.number, fp.complement, fp.district, fp.city, fp.uf, fp.email,
    fp.society_uf, fp.society_number, fp.cnpj, fp.phone,
    (select array_agg(e.field) from jsonb_array_elements_text(fp.read -> 'fields') as e(field)), fp.read ->> 'source',
    coalesce(private.firm_role() in ('owner', 'admin'), false)
  from core.firms f
  left join core.firm_profile fp on fp.org_id = f.id
  where f.id = (select private.firm())
$$;
