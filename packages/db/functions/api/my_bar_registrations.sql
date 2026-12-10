-- The person's registrations at the bar (parity ID-020), the principal first, read under the policies of whoever reads.
create or replace function api.my_bar_registrations()
returns table (id uuid, uf text, number text, kind text)
language sql stable
as $$
  select r.id, r.uf, r.number, r.kind
  from core.bar_registrations r
  where r.user_id = (select auth.uid())
  order by r.kind = 'principal' desc, r.uf
$$;
