-- The level the person who reads holds over the firm's books (FI-001): who decides for the firm (a sócio, or who
-- manages the account in a firm with no sócio, private.decides) configures always; everybody else reads at the level
-- who decides gave them (fin.access), "costs" with none, as they read the cases. Nothing in a support visit, which reads
-- none of the books (D43): the visit's transaction sees "none". Read once per query by the policies, as
-- (select private.finance_level()); the levels: none, costs (only the cases' costs), view, operate, configure.
create or replace function private.finance_level() returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when auth.uid() is null or private.firm() is null then 'none'
    when current_setting('app.visit', true) = 'on' then 'none'
    when private.decides() then 'configure'
    else coalesce((select a.level from fin.access a where a.org_id = private.firm() and a.user_id = auth.uid()),
                  'costs')
  end
$$;
