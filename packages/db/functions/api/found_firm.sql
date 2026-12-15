-- Founds the firm the operator invited the person to found (parity ID-015; D5, D3): the person becomes its titular
-- with the function they chose, under the name they keep or change. One transaction: the firm, the membership, the
-- invitation accepted and its links closed, what the firm may (the founding plan, D5), the event in the trail. Returns
-- the firm.
create or replace function api.found_firm(p_invitation uuid, p_name text, p_function core.firm_function)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  inv core.invitations;
  clean text := btrim(coalesce(p_name, ''));
  firm uuid;
begin
  inv := private.invitation_take(p_invitation, 'found');
  if char_length(clean) not between 2 and 120 then
    raise exception 'firm_name_invalid' using errcode = '22023';
  end if;
  if p_function is null then
    raise exception 'function_required' using errcode = '22023';
  end if;
  insert into core.firms (name, created_by) values (clean, auth.uid()) returning id into firm;
  insert into core.memberships (org_id, user_id, role, firm_function) values (firm, auth.uid(), 'owner', p_function);
  -- The first person of the Time (F11, TR-059), a partner's bond the partner's.
  perform private.team_join(firm, auth.uid(), p_function);
  -- The board the firm starts with (F11, TR-028).
  perform private.task_columns_seed(firm);
  perform private.entitlements_found(firm);
  update core.invitations set accepted_at = now(), accepted_by = auth.uid() where id = inv.id;
  perform private.invitation_close(inv.id);
  perform set_config('app.firm', firm::text, true);
  perform private.record_audit('core.firm_founded', firm, 'firm', firm::text,
    jsonb_build_object('invitation', inv.id, 'function', p_function));
  perform private.usage_event('escritorio.criado', firm);
  perform private.welcome(firm);
  return firm;
end
$$;
