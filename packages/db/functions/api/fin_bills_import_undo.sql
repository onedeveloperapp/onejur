-- Who enters in the books undoes a batch of old bills (FI-031), with the reason: every bill it opened that is still open
-- with nothing paid is cancelled (reverted); one already paid, in part or whole, is kept (kept). Once per batch. On the
-- record. Answers how many were cancelled and how many kept.
create or replace function api.fin_bills_import_undo(p_batch uuid, p_reason text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  v_reason text := nullif(btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g')), '');
  r record;
  v_reverted int := 0;
  v_kept int := 0;
begin
  if v_reason is null or char_length(v_reason) not between 3 and 300 then
    raise exception 'reason' using errcode = '22023';
  end if;
  perform 1 from ops.import_batches y where y.id = p_batch and y.org_id = firm and y.kind = 'bills' for update;
  if not found then
    raise exception 'batch_not_found' using errcode = 'P0002';
  end if;
  if exists (select 1 from ops.import_batches y where y.id = p_batch and y.state <> 'done') then
    raise exception 'batch_reverted' using errcode = '22023';
  end if;
  for r in
    select x.line, b.id, b.status, b.paid_cents
    from ops.import_rows x join fin.bills b on b.id = x.bill_id
    where x.batch_id = p_batch and x.outcome = 'created'
    order by x.line
    for update of b
  loop
    if r.status = 'open' and r.paid_cents = 0
       and not exists (select 1 from fin.bill_payments p where p.bill_id = r.id and p.undone_at is null) then
      update fin.bills
      set status = 'cancelled', closed_at = now(), closed_by = auth.uid(), closed_reason = v_reason, updated_at = now()
      where id = r.id;
      perform private.finance_bill_recompute(r.id);
      update ops.import_rows set outcome = 'reverted', decided_at = now() where batch_id = p_batch and line = r.line;
      v_reverted := v_reverted + 1;
    else
      update ops.import_rows set outcome = 'kept', decided_at = now() where batch_id = p_batch and line = r.line;
      v_kept := v_kept + 1;
    end if;
  end loop;
  update ops.import_batches set state = 'reverted', reverted_at = now(), updated_at = now() where id = p_batch;
  perform private.record_audit('fin.bills_import_undone', firm, 'import_batch', p_batch::text,
    jsonb_build_object('reverted', v_reverted, 'kept', v_kept));
  return jsonb_build_object('reverted', v_reverted, 'kept', v_kept);
end
$$;
