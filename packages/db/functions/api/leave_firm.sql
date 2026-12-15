-- The person leaves the firm they belong to (parity ID-019). The titular cannot: a firm always has one, so they
-- transfer it first. Who manages the firm is told on the bell; the person's next request finds no firm.
create or replace function api.leave_firm() returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  mine core.memberships;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  perform private.team_lock(firm);
  mine := private.team_member(firm, auth.uid());
  if mine.role = 'owner' then
    raise exception 'owner_transfers_first' using errcode = '22023';
  end if;
  perform private.record_audit('core.member_left', firm, 'membership', mine.id::text,
    jsonb_build_object('role', mine.role, 'function', mine.firm_function));
  perform private.team_notify(firm, 'identidade.bell.member_left', 'member_left:' || mine.id::text, array[auth.uid()]);
  -- The Time keeps the person, their access ended today as one who left the firm (F11, TR-059).
  perform private.team_left(firm, auth.uid(), 'left_firm');
  delete from core.memberships where id = mine.id;
end
$$;
