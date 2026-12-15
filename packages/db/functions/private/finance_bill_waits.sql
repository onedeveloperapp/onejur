-- What a bill waits for (FI-078, FI-A03, FI-038), one definition for the bills' commands and the hourly check: the
-- kinds of attention that should be open for it, from what is stored, never from the clock (each line shows from its
-- moment and the screens group it by its day):
--   fin.conta_a_pagar         a bill to pay still open with something owed: shown from the setting's days before its
--                             day ("Hoje e próximos dias") and, past it, "Atrasado";
--   fin.a_cobrar              a bill to receive still open, for a person to charge or inform only once OneJur stopped
--                             reminding it: the firm's reminders off, the bill set aside, or its ladder ended (the step
--                             after kept); shown from the day after its due day, never while OneJur is still reminding;
--   fin.lembretes_terminaram  a bill to receive whose reminders ended with something sent and nothing paid, for who
--                             decides for the firm.
-- p_end is the state of the step after (ops.outbound_notices), or null while it was not kept.
create or replace function private.finance_bill_waits(
  p_direction text,
  p_status text,
  p_rest bigint,
  p_off boolean,
  p_reminders_on boolean,
  p_end text
) returns text[]
language sql immutable set search_path = ''
as $$
  select array_remove(array[
    case when p_status = 'open' and p_rest > 0 and p_direction = 'pay' then 'fin.conta_a_pagar' end,
    case when p_status = 'open' and p_rest > 0 and p_direction = 'receive'
              and (not coalesce(p_reminders_on, false) or p_off or p_end is not null) then 'fin.a_cobrar' end,
    case when p_status = 'open' and p_rest > 0 and p_direction = 'receive' and not p_off and p_end = 'sent'
         then 'fin.lembretes_terminaram' end
  ], null)
$$;
