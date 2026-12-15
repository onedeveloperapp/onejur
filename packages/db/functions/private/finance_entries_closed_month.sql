-- The invariant of a closed month (FI-072), on every path that writes an entry: a person writes no entry by hand whose
-- day or month of competence is in a month closed and not reopened, and cancels or changes the value, the day, the
-- month, the category, the account or the kind of none in such a month (the base's commands refuse it first, with the
-- words of the field; this keeps every other path honest). OneJur's entries, and a person's entry of a line of the
-- bank's statement, still come in: they are the bank's facts, and the report says how many came after the month
-- closed. The trigger fin.entries_closed_month.
create or replace function private.finance_entries_closed_month() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.source = 'manual' and new.statement_line_id is null
       and (private.finance_month_closed(new.org_id, new.occurred_on)
            or private.finance_month_closed(new.org_id, new.competence_on)) then
      raise exception 'month_closed' using errcode = '22023';
    end if;
    return new;
  end if;
  if auth.uid() is null then
    return new;
  end if;
  if (new.cancelled_at is not null and old.cancelled_at is null)
     or (new.cents, new.occurred_on, new.competence_on, new.category_id, new.account_id, new.kind)
        is distinct from (old.cents, old.occurred_on, old.competence_on, old.category_id, old.account_id, old.kind) then
    if private.finance_month_closed(old.org_id, old.occurred_on) or private.finance_month_closed(old.org_id, old.competence_on)
       or private.finance_month_closed(new.org_id, new.occurred_on)
       or private.finance_month_closed(new.org_id, new.competence_on) then
      raise exception 'month_closed' using errcode = '22023';
    end if;
  end if;
  return new;
end
$$;
