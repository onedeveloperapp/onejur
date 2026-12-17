-- Whether a case counts as one the firm closed (parity MK-036; marketing-6): never one brought in (an import, the DJEN)
-- nor one refused. The one rule of a case closed that Resultados counts with (api.marketing_results) and the cut of
-- /casos its number opens (private.gestao_case_cut_ok), so the number opens a list of its size; the span and the test
-- cases are each caller's. No SET clause and no sub-select, so the planner inlines it.
create or replace function private.results_case_closed(p_origin text, p_stage text) returns boolean
language sql immutable
as $$
  select coalesce(p_origin not in ('import', 'djen') and p_stage <> 'refused', false)
$$;
