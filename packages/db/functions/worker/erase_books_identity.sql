-- The books forget who a movement was of past its years (class livros of ops.retention_policies; FI-013, the rule
-- guarda-v1, D10): an entry whose day is before the day the books keep from loses who it was of, what was written of it
-- and its case; a line of a bank's statement loses the bank's memo, the key built from it (which becomes the line's own
-- id) and the name OneJur read in it. The value, the day, the account and the category stay, as the fiscal record asks.
-- The day kept from is the later of the two the platform says, so a movement is never forgotten sooner than either: the
-- class's term (p_before, from ops.retention) and the books' own years (finance.keep_years). Called by worker.retention,
-- in batches, so a long stop of the worker never makes one long statement. Answers how many rows forgot.
create or replace function worker.erase_books_identity(p_before timestamptz) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  years int := greatest(coalesce(((select private.knobs()) -> 'finance' ->> 'keep_years')::int, 6), 1);
  cutoff date := least((p_before at time zone 'America/Sao_Paulo')::date,
                       (private.brasilia_today() - make_interval(years => years))::date);
  batch int := 2000;
  v_rows int;
  v_total int := 0;
begin
  loop
    update fin.entries e
    set counterparty = null, description = null, case_id = null, deidentified_at = now()
    where e.id in (
      select x.id from fin.entries x
      where x.deidentified_at is null and x.occurred_on < cutoff
      order by x.occurred_on
      limit batch
      for update skip locked
    );
    get diagnostics v_rows = row_count;
    v_total := v_total + v_rows;
    exit when v_rows < batch;
  end loop;
  -- What the AI wrote of a cost of marketing that was such an entry goes with it (MK-037).
  update mkt.cost_channels x set proposed_reason = null, updated_at = now()
  from fin.entries e
  where x.entry_id = e.id and e.deidentified_at is not null and x.proposed_by = 'ai' and x.proposed_reason is not null;
  loop
    update fin.statement_lines l
    set memo = '', line_key = 'x|' || l.id::text, ai_counterparty = null, deidentified_at = now()
    where l.id in (
      select x.id from fin.statement_lines x
      where x.deidentified_at is null and x.posted_on < cutoff
      order by x.posted_on
      limit batch
      for update skip locked
    );
    get diagnostics v_rows = row_count;
    v_total := v_total + v_rows;
    exit when v_rows < batch;
  end loop;
  return v_total;
end
$$;
