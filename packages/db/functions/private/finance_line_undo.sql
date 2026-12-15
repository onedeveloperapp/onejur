-- Undoes what was decided of a line (FI-018, FI-021, FI-062), in the transaction of the command that asked: the entry
-- the decision wrote is cancelled with the reason (both legs of a transfer, the other leg's line waiting again), by the
-- path of api.fin_entry_cancel (private.finance_entry_cancelled: the bill it paid reopens and its receipt is voided, the
-- client's money it read is undone); an entry written by hand it joined is let go and stays; what OneJur did is marked
-- undone on its ledger. The line waits again, for a person (undone_at), unless p_wait is false (the statement leaves).
-- Answers the accounts it moved.
create or replace function private.finance_line_undo(p_line uuid, p_reason text, p_wait boolean default true)
returns uuid[]
language plpgsql volatile security definer set search_path = ''
as $$
declare
  l fin.statement_lines;
  e fin.entries;
  leg record;
  moved uuid[] := '{}';
begin
  select * into l from fin.statement_lines x where x.id = p_line for update;
  if not found or l.state = 'pending' then
    return moved;
  end if;
  moved := array[l.account_id];
  if l.state = 'entered' and l.entry_id is not null then
    select * into e from fin.entries x where x.id = l.entry_id;
    for leg in
      select x.id, x.account_id, x.work_id, x.statement_line_id from fin.entries x
      where x.org_id = l.org_id and x.cancelled_at is null
        and (x.id = e.id or (e.transfer_id is not null and x.transfer_id = e.transfer_id))
      order by x.id
      for update
    loop
      update fin.entries
      set cancelled_at = now(), cancelled_by = auth.uid(), cancelled_reason = left(p_reason, 300)
      where id = leg.id;
      perform private.finance_entry_cancelled(leg.id);
      if leg.work_id is not null then
        perform private.undo_work(leg.work_id);
      end if;
      moved := moved || leg.account_id;
      -- The other leg of a transfer: its line waits again, as OneJur's work on it is undone with this one.
      if leg.statement_line_id is not null and leg.statement_line_id <> l.id then
        update fin.statement_lines
        set state = 'pending', entry_id = null, decided_by = null, decided_by_one = false, decided_rule = null,
            decided_at = null, decided_work_id = null, undone_at = case when p_wait then now() end
        where id = leg.statement_line_id and state <> 'pending';
      end if;
    end loop;
  elsif l.state = 'matched' and l.entry_id is not null then
    update fin.entries set statement_line_id = null where id = l.entry_id and statement_line_id = l.id;
  end if;
  if l.decided_work_id is not null then
    perform private.undo_work(l.decided_work_id);
  end if;
  update fin.statement_lines
  set state = 'pending', entry_id = null, decided_by = null, decided_by_one = false, decided_rule = null,
      decided_at = null, decided_work_id = null, undone_at = case when p_wait then now() end
  where id = l.id;
  return moved;
end
$$;
