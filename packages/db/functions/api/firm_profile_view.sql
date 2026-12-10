-- What "Dados do escritório" shows (parity ID-021, ID-022): the firm's name and where it is, and whether whoever reads
-- may change them (who manages the firm account). Read under the policies of whoever reads: a person of another firm,
-- or with the second factor due, reads nothing.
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
  can_edit boolean
)
language sql stable
as $$
  select f.name, fp.postal_code, fp.street, fp.number, fp.complement, fp.district, fp.city, fp.uf, fp.email,
    fp.society_uf, fp.society_number, coalesce(private.firm_role() in ('owner', 'admin'), false)
  from core.firms f
  left join core.firm_profile fp on fp.org_id = f.id
  where f.id = (select private.firm())
$$;
