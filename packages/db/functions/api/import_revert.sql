-- A person undoes an import, a few lines a call (parity CA-091): each case it opened that nobody touched since goes,
-- with its lawsuit and, when nothing else of the firm names them, the people the batch brought; a case someone touched
-- stays and the line says it was kept. Lines never written are given up. On the trail when the undo is done. The
-- person calls again until it is done. Returns whether it is done and how the lines stand.
create or replace function api.import_revert(p_batch uuid)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b ops.import_batches := private.import_batch_writer(p_batch);
  v_per int := coalesce(((select private.knobs()) -> 'import' ->> 'rows_per_call')::int, 200);
  r ops.import_rows;
  v_left int;
begin
  -- A spreadsheet of the previous system's deadlines (TB-044) is no portfolio: its deadlines are settled one by one.
  if b.kind <> 'portfolio' then
    raise exception 'batch_not_found' using errcode = 'P0002';
  end if;
  if b.state not in ('applying', 'done', 'reverting') then
    raise exception 'batch_not_written' using errcode = '22023';
  end if;
  if b.state <> 'reverting' then
    update ops.import_batches set state = 'reverting', updated_at = now() where id = b.id;
  end if;
  for r in
    select * from ops.import_rows x where x.batch_id = b.id and x.outcome = 'created' order by x.line limit v_per
  loop
    if r.case_id is null or not exists (select 1 from cases.cases c where c.id = r.case_id) then
      update ops.import_rows set outcome = 'reverted', decided_at = now() where batch_id = b.id and line = r.line;
    elsif private.import_case_touched(r.case_id, r.decided_at) then
      update ops.import_rows set outcome = 'kept', code = 'touched', decided_at = now()
        where batch_id = b.id and line = r.line;
    else
      delete from cases.cases where id = r.case_id and org_id = b.org_id;
      if r.person_created then
        begin
          delete from core.people p
          where p.id = r.person_id and p.org_id = b.org_id
            and not exists (select 1 from cases.parties x where x.person_id = p.id);
        exception when foreign_key_violation then
          null;
        end;
      end if;
      update ops.import_rows set outcome = 'reverted', decided_at = now() where batch_id = b.id and line = r.line;
    end if;
  end loop;

  select count(*) into v_left from ops.import_rows x where x.batch_id = b.id and x.outcome = 'created';
  if v_left = 0 then
    update ops.import_rows set outcome = 'refused', code = 'undone', decided_at = now()
      where batch_id = b.id and outcome = 'pending';
    update ops.import_rows set data = jsonb_build_object('cnj', data ->> 'cnj') where batch_id = b.id;
    update ops.import_batches set state = 'reverted', reverted_at = now(), updated_at = now() where id = b.id;
    perform private.attention_close('cases.import_half', b.org_id, 'import_batch', b.id::text);
    perform private.record_audit('cases.import_reverted', b.org_id, 'import_batch', b.id::text,
      private.import_counts(b.id));
  else
    update ops.import_batches set updated_at = now() where id = b.id;
    perform private.attention_open('cases.import_half', b.org_id, 'import_batch', b.id::text, null, b.created_by);
  end if;
  return jsonb_build_object('done', v_left = 0, 'counts', private.import_counts(b.id));
end
$$;
