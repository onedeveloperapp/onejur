-- lawsuits.piece_write is due for every piece writing with no job of it, lawsuits.piece_issue for every approved piece
-- not issued and not waiting for a fact, with none, lawsuits.piece_receive for every petition a lawyer sent ready that
-- is not a PDF yet, and cases.advance for a case whose petition is due (E: the hourly net). A piece writing for more
-- than a day with no job is given up, and one receiving as long is said not to read, waiting for a lawyer.
create or replace function worker.reconcile_piece() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v int;
  w int;
begin
  update lawsuits.pieces p set status = 'failed', failure = 'gave_up', revise_note = null, updated_at = now()
  where p.status = 'writing' and p.updated_at < now() - interval '1 day'
    and not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.piece_write' and j.key = p.id::text);
  -- A petition sent ready that never became a PDF waits for a lawyer, as the worker's own refusal does.
  perform worker.piece_received(p.id, p.source_file_id, null, 'sent_unreadable')
  from lawsuits.pieces p
  where p.status = 'receiving' and p.updated_at < now() - interval '1 day'
    and not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.piece_receive' and j.key = p.id::text);
  select count(private.enqueue('lawsuits.piece_write', p.id::text, p.org_id))::int into v
  from lawsuits.pieces p
  where p.status = 'writing'
    and not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.piece_write' and j.key = p.id::text);
  select count(private.enqueue('lawsuits.piece_issue', p.id::text, p.org_id))::int into w
  from lawsuits.pieces p
  where p.status = 'approved' and p.file_id is null and p.issue_missing is null
    and not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.piece_issue' and j.key = p.id::text);
  select w + count(private.enqueue('lawsuits.piece_receive', p.id::text, p.org_id))::int into w
  from lawsuits.pieces p
  where p.status = 'receiving'
    and not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.piece_receive' and j.key = p.id::text);
  -- The facts of a petition being written for the client with no job of it.
  select w + count(private.enqueue('lawsuits.piece_facts_write', f.piece_id::text, f.org_id))::int into w
  from lawsuits.piece_facts f
  where f.status = 'writing'
    and not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.piece_facts_write' and j.key = f.piece_id::text);
  -- A case whose petition is due (the plan confirmed, the account in order) with no advance asked: asked again.
  select v + count(private.enqueue('cases.advance', c.id::text, c.org_id))::int into v
  from cases.cases c
  where c.stage not in ('closed', 'refused') and exists (select 1 from private.piece_due(c.id))
    and not exists (select 1 from ops.jobs j where j.kind = 'cases.advance' and j.key = c.id::text);
  return v + w;
end
$$;
