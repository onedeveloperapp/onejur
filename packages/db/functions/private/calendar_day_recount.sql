-- A day of a court's forensic calendar written, changed or taken out, by the operator, a seed or a migration (parity
-- TB-006; docs/PLANO.md 4.5): each deadline still in force of a lawsuit of that court whose count reads the day (from 7
-- days before its start to 800 after, as worker.deadline_count_target reads it) is counted again, in the same
-- transaction. A count that moves a confirmed deadline sends it to be seen again (worker.deadline_counted), never
-- moves it. A signed-in operator enqueues with no firm, since private.enqueue gives a person only their own.
create or replace function private.calendar_day_recount() returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform private.enqueue('lawsuits.deadline_count', d.id::text, case when auth.uid() is null then d.org_id end)
  from lawsuits.deadlines d
  join lawsuits.lawsuits l on l.id = d.lawsuit_id and l.org_id = d.org_id
  where d.status in ('counting', 'to_confirm', 'open', 'review') and d.trigger <> 'previous_system'
    and ((tg_op <> 'DELETE' and l.court = new.court and new.day between d.start_on - 7 and d.start_on + 800)
      or (tg_op <> 'INSERT' and l.court = old.court and old.day between d.start_on - 7 and d.start_on + 800));
  return null;
end
$$;
