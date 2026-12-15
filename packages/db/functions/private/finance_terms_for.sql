-- The fee terms in force for a case (FI-041, FI-A01; general management first, the owner, 2026-12-05): the most
-- specific the firm confirmed, for every firm by its area and kind of case, and the module's only for a case of a
-- module the firm has. In order: the module, the area and kind of case, the area, the kind of case, then the terms for
-- every case. Terms by a module's kind of problem (incident) are read through the module's contract when it comes
-- (F13, E17): until then a term that names a problem applies to no case.
create or replace function private.finance_terms_for(p_case uuid) returns fin.fee_terms
language sql stable security definer set search_path = ''
as $$
  select t.*
  from cases.cases c
  join fin.fee_terms t on t.org_id = c.org_id and t.archived_at is null
  where c.id = p_case
    and (t.area_id is null or t.area_id = c.area_id)
    and (t.case_type is null or t.case_type = c.case_type)
    and (t.module_key is null
         or (t.module_key = c.module_key
             and exists (select 1 from core.firm_modules m where m.org_id = c.org_id and m.module_key = c.module_key)))
    and t.incident is null
  order by (t.module_key is not null) desc, (t.area_id is not null and t.case_type is not null) desc,
           (t.area_id is not null) desc, (t.case_type is not null) desc, t.confirmed_at desc
  limit 1
$$;
