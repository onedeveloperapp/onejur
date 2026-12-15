-- What waits of a bill (FI-078, FI-A03, FI-038), written again whenever the bill changes, by every command and work
-- that writes a bill (the base's payment and its undoing through private.finance_bill_recompute): the lines
-- private.finance_bill_waits says it should have are opened with their moment, their day and what is still owed of it,
-- and the others closed. A bill to pay shows from the setting's days before its day ("Hoje e próximos dias") and is
-- "Atrasado" past it; a bill to receive is for a person to charge or inform only once its reminders are off or ended;
-- one whose reminders ended with something sent is told to who decides for the firm.
create or replace function private.finance_bill_attention(p_bill uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b fin.bills;
  v_on boolean;
  v_end text;
  v_waits text[] := '{}';
  v_soon int := coalesce(((select private.knobs()) -> 'finance_bills' ->> 'soon_days')::int, 7);
  v_kind text;
begin
  select * into b from fin.bills x where x.id = p_bill;
  if not found then
    return;
  end if;
  select s.reminders_on into v_on from fin.firm_settings s where s.org_id = b.org_id and s.opened_on is not null;
  if found then
    select r.state into v_end from ops.outbound_notices r
    where r.kind = 'fin.bill_reminder' and r.subject_type = 'fin_bill' and r.subject_id = b.id::text
      and r.occurrence = 'after';
    v_waits := private.finance_bill_waits(b.direction, b.status, b.cents - b.paid_cents, b.remind_off_at is not null,
                                          v_on, v_end);
  end if;
  foreach v_kind in array array['fin.conta_a_pagar', 'fin.a_cobrar', 'fin.lembretes_terminaram'] loop
    if v_kind = any (v_waits) then
      perform private.attention_open(v_kind, b.org_id, 'fin_bill', b.id::text,
        p_due_at => private.brasilia_start(b.due_on),
        p_shows_from => case v_kind
          when 'fin.conta_a_pagar' then private.brasilia_start(b.due_on - v_soon)
          when 'fin.a_cobrar' then private.brasilia_start(b.due_on + 1)
          else now()
        end,
        p_detail => jsonb_build_object('cents', b.cents - b.paid_cents));
    else
      perform private.attention_close(v_kind, b.org_id, 'fin_bill', b.id::text);
    end if;
  end loop;
end
$$;
