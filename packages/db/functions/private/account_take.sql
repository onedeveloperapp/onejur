-- The order of a case's facts is written again from every account ready (parity CA-031): it goes back to being
-- written, keeping its rounds and what the client and the firm said of the one before, and OneJur writes it
-- (cases.account_order).
create or replace function private.account_take(p_case uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_org uuid;
begin
  select c.org_id into v_org from cases.cases c where c.id = p_case;
  insert into cases.account_order (case_id, org_id, state)
  values (p_case, v_org, 'ordering')
  on conflict (case_id) do update
  set state = 'ordering', state_since = now(), failed_code = null, approval_id = null, decided_how = null,
      updated_at = now();
  perform private.enqueue('cases.account_order', p_case::text, v_org, '{}'::jsonb, now());
  perform private.account_attention(p_case);
end
$$;
