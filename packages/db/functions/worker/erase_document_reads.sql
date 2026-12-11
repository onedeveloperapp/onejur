-- What was read of a document for a registration, whatever it came to, past its term (class leituras).
-- Called by worker.retention with the instant its class keeps from. Answers how many rows left.
create or replace function worker.erase_document_reads(p_before timestamptz) returns int
language sql volatile security definer set search_path = ''
as $$
  with gone as (
    delete from ai.document_reads r where r.finished_at < p_before returning 1
  )
  select count(*)::int from gone
$$;
