-- An account leaves a firm (parity TR-059, TR-063): called by the commands that take a person out (account_removed)
-- and let a person leave (left_firm), in their transaction, while the membership is still there. The access ends now;
-- with no exit registered, the exit is today, said as what happened; with one registered, it stays as it was said. A
-- member the Time had no row of gets one, so the Time keeps everybody who worked in the firm.
create or replace function private.team_left(p_org uuid, p_user uuid, p_kind text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m core.memberships;
begin
  if p_kind not in ('account_removed', 'left_firm') then
    raise exception 'left_kind_invalid' using errcode = '22023';
  end if;
  if not exists (select 1 from work.team_people t where t.org_id = p_org and t.user_id = p_user) then
    select * into m from core.memberships x where x.org_id = p_org and x.user_id = p_user;
    if m.id is null then
      return;
    end if;
    perform private.team_join(p_org, p_user, m.firm_function);
  end if;
  update work.team_people t
  set access_ended_at = coalesce(t.access_ended_at, now()),
      left_on = coalesce(t.left_on, private.brasilia_today()),
      left_kind = coalesce(t.left_kind, p_kind),
      left_by = case when t.left_kind is null and p_kind = 'account_removed' then auth.uid() else t.left_by end,
      updated_at = now()
  where t.org_id = p_org and t.user_id = p_user;
end
$$;
