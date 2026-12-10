-- What the frame of the logged area names (docs/PLANO.md 4.6): the firm's name and the person's, read under the
-- policies of whoever reads, after my_viewer wrote the firm into the transaction. A person with no firm, or with the
-- second factor due, reads no firm; a name never comes from another firm.
create or replace function api.my_frame()
returns table (firm_name text, person_name text)
language sql stable
as $$
  select (select f.name from core.firms f where f.id = (select private.firm())),
         (select p.display_name from core.profiles p where p.id = (select auth.uid()))
$$;
