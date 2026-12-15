-- The send of an accountant's package ended (fin.accountant_package; FI-075): the notice says how (sent, failed,
-- skipped or unconfirmed, with the reason's code) and the books' screens hear it by their mark. Answers whether it
-- changed.
create or replace function worker.finance_package_done(p_notice bigint, p_state text, p_reason text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_org uuid;
  changed boolean;
begin
  select n.org_id into v_org from ops.outbound_notices n where n.id = p_notice and n.kind = 'fin.accountant_package';
  if v_org is null then
    return false;
  end if;
  changed := worker.notice_done(p_notice, p_state, p_reason);
  if changed then
    perform private.mark_firm(v_org, 'financeiro');
  end if;
  return changed;
end
$$;
