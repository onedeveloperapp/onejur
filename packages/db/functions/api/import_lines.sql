-- The lines of a batch that did not go as they were (parity CA-088): refused with their code, found already in the
-- firm, or kept by the undo, each with its line and its number, the first 200; the rest are counted.
create or replace function api.import_lines(p_batch uuid)
returns table (line int, cnj text, outcome text, code text, case_id uuid, case_number int)
language sql stable security definer set search_path = ''
as $$
  select r.line, r.data ->> 'cnj', r.outcome, r.code, c.id, c.number
  from ops.import_rows r
  join ops.import_batches b on b.id = r.batch_id
  left join cases.cases c on c.id = r.case_id
  where r.batch_id = p_batch and b.org_id = private.firm() and private.aal_ok() and b.kind = 'portfolio'
    and r.outcome in ('refused', 'exists', 'kept')
  order by r.line
  limit 200
$$;
