-- The answers a run keeps past their time leave it (D10: 30 days, ai_output_days): the answer lives in the domain's
-- row, and the run keeps only its metadata, its hash, its tokens and its cost. In batches, so a long stop of the
-- worker never makes one long statement. Answers how many answers left.
create or replace function worker.ai_output_retention(p_batch int default 5000) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_total int := 0;
  v_rows int;
begin
  loop
    update ai.runs r set output = null, output_until = null
    where r.id in (
      select x.id from ai.runs x
      where x.output is not null and x.output_until <= now()
      limit p_batch
      for update skip locked
    );
    get diagnostics v_rows = row_count;
    v_total := v_total + v_rows;
    exit when v_rows < p_batch;
  end loop;
  return v_total;
end
$$;
