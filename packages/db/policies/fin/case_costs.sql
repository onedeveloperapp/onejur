-- A case's costs are read by anybody of the firm who reads the books at all, as the case (FI-049): from the level
-- "costs" up, never "none" (and never in a support visit, which reads at "none"). Restrictive, beside the generated
-- firm and second-factor policies.
drop policy if exists books_level on fin.case_costs;
create policy books_level on fin.case_costs as restrictive to authenticated
  using ((select private.finance_level()) <> 'none');
