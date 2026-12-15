-- What waits of a client's part of a release (FI-057 to FI-059, FI-078), written again whenever the part changes: a
-- part owed to the client waits to be passed on by its day (fin.repasse, late the day after, said in red); a part held
-- waits for a sócio to decide it (fin.parte_retida); a minor's part waits for what the judge orders of it
-- (fin.parte_de_menor). Anything else waits for nobody. The same as the hourly check's predicates.
create or replace function private.finance_share_lines(p_share uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s fin.shares;
begin
  select * into s from fin.shares where id = p_share;
  if not found then
    return;
  end if;
  if s.status = 'owed' then
    perform private.attention_open('fin.repasse', s.org_id, 'share', s.id::text, s.case_id,
      p_due_at => (s.due_on::timestamp at time zone 'America/Sao_Paulo'),
      p_late_at => ((s.due_on + 1)::timestamp at time zone 'America/Sao_Paulo'),
      p_detail => jsonb_build_object('cents', s.payable_cents));
  else
    perform private.attention_close('fin.repasse', s.org_id, 'share', s.id::text);
  end if;
  if s.status = 'held' then
    perform private.attention_open('fin.parte_retida', s.org_id, 'share', s.id::text, s.case_id,
      p_detail => jsonb_build_object('cents', s.held_cents));
  else
    perform private.attention_close('fin.parte_retida', s.org_id, 'share', s.id::text);
  end if;
  if s.status = 'minor' and s.minor_order is null then
    perform private.attention_open('fin.parte_de_menor', s.org_id, 'share', s.id::text, s.case_id,
      p_detail => jsonb_build_object('cents', s.gross_cents));
  else
    perform private.attention_close('fin.parte_de_menor', s.org_id, 'share', s.id::text);
  end if;
end
$$;
