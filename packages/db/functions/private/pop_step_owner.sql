-- Who a POP's step is of, as the POP says and the case stands (parity TR-032; ONE's pop_step_owner): {owner, by_one,
-- one_work, message}. Who cares for the case; the lawyer of the lawsuit (the deadline's, else who cares for the case);
-- the person of a function with the fewest open tasks (who cares for the case first, when they are of it); a person still
-- of the firm; who applies it; or OneJur's own work: the piece of a deadline OneJur writes, or telling the case's client.
-- Failing all, who cares for the case, else who applies it (nobody when OneJur applies it).
create or replace function private.pop_step_owner(
  p_org uuid, p_step jsonb, p_case uuid, p_deadline uuid, p_applier uuid
) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_who text := p_step ->> 'who';
  v_responsible uuid;
  v_chosen uuid;
  v_function text := p_step ->> 'function';
  v_member boolean;
begin
  if p_case is not null then
    select c.responsible_id into v_responsible from cases.cases c
    where c.id = p_case and c.org_id = p_org
      and exists (select 1 from core.memberships m where m.org_id = p_org and m.user_id = c.responsible_id);
  end if;
  if v_who = 'one' and p_step ->> 'one_work' = 'piece' and p_deadline is not null
     and private.task_one_writes_piece(p_deadline) then
    return jsonb_build_object('owner', null, 'by_one', true, 'one_work', 'piece', 'message', null);
  end if;
  if v_who = 'one' and p_step ->> 'one_work' = 'notify_client' and p_case is not null
     and char_length(btrim(coalesce(p_step ->> 'message', ''))) between 2 and 700 then
    return jsonb_build_object('owner', null, 'by_one', true, 'one_work', 'notify_client',
      'message', btrim(p_step ->> 'message'));
  end if;
  v_chosen := case v_who
    when 'responsible' then v_responsible
    when 'case_lawyer' then coalesce(
      (select w.user_id from lawsuits.deadlines d
       join lawsuits.lawyers w on w.lawsuit_id = d.lawsuit_id
       where d.id = p_deadline
         and exists (select 1 from core.memberships m where m.org_id = p_org and m.user_id = w.user_id)
       order by w.user_id limit 1),
      v_responsible)
    when 'function' then (
      select m.user_id from core.memberships m
      where m.org_id = p_org and m.firm_function::text = v_function
      order by (m.user_id = v_responsible) desc nulls last,
        (select count(*) from work.tasks t where t.org_id = p_org and t.owner_id = m.user_id and t.done_at is null),
        m.created_at, m.user_id
      limit 1)
    when 'person' then (
      select m.user_id from core.memberships m where m.org_id = p_org and m.user_id::text = p_step ->> 'user')
    when 'applier' then p_applier
    else v_responsible
  end;
  v_member := v_chosen is not null;
  return jsonb_build_object('owner', case when v_member then v_chosen else coalesce(v_responsible, p_applier) end,
    'by_one', false, 'one_work', null, 'message', null);
end
$$;
