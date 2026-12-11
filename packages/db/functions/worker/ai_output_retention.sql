-- The answers a run keeps past their time leave it (D10: 30 days, ai_output_days): the answer lives in the domain's
-- row, and the run keeps only its metadata, its hash, its tokens and its cost. In batches, so a long stop of the
-- worker never makes one long statement. An answer that waits for a person has no time (output_until is null) and
-- stays; an approved answer leaves its approval past the same time from its decision. The class saida_da_ia of
-- ops.retention_policies: the sweep is recorded with the others. Answers how many left.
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
  loop
    update ai.approvals a set final_output = null
    where a.id in (
      select x.id from ai.approvals x
      where x.final_output is not null
        and x.decided_at <= now() - make_interval(days => coalesce((private.knobs() ->> 'ai_output_days')::int, 30))
      limit p_batch
      for update skip locked
    );
    get diagnostics v_rows = row_count;
    v_total := v_total + v_rows;
    exit when v_rows < p_batch;
  end loop;
  insert into ops.retention_runs (class, before, erased)
  values ('saida_da_ia', now() - make_interval(days => coalesce((private.knobs() ->> 'ai_output_days')::int, 30)), v_total);
  return v_total;
end
$$;
