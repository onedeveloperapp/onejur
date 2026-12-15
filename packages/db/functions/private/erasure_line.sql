-- One erasure for the copy outside the vendor (docs/PLANO.md 4.8): a line of ids and instant, written in the erasure's
-- own transaction, and the job that appends it to the bucket (ops.erasure_log, lane copias) enqueued with it, so the
-- erasure never waits on the network. Where no copies' process ever started (no beat of `copias`), the line waits and
-- the process enqueues it when it starts (worker.copias_started). Kinds: person (a person's data, in a firm), account
-- (a login, with the firm it was in, if any) and firm (a firm deleted whole). Returns the line.
create or replace function private.erasure_line(p_kind text, p_firm uuid, p_subject uuid) returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id bigint;
begin
  insert into ops.erasure_lines (kind, firm, subject) values (p_kind, p_firm, p_subject) returning id into v_id;
  if exists (select 1 from ops.worker_beats b where b.process = 'copias') then
    perform private.enqueue('ops.erasure_log', v_id::text, null, '{}'::jsonb);
  end if;
  return v_id;
end
$$;
