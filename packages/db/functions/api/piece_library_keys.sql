-- The keys of the sources a piece of the firm may cite (parity IA-036): the firm's live ones and the platform's live
-- general ones and those of the case's module, as the gate reads a lawyer's text against them.
create or replace function api.piece_library_keys(p_piece uuid) returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(distinct x.key), '{}')
  from lawsuits.pieces p
  join cases.cases c on c.id = p.case_id
  cross join lateral (
    select s.key from docs.legal_sources s where s.org_id = p.org_id and s.retired_at is null
    union all
    select r.key from ref.legal_sources r
    where r.retired_at is null and (r.module_key is null or r.module_key = c.module_key)
  ) x
  where p.id = p_piece and p.org_id = private.firm() and auth.uid() is not null and private.aal_ok()
$$;
