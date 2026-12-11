-- The executor's check in a firm the operator chose (parity IA-011): a row of ai.checks and the job ai.check on the
-- interactive lane, which runs the task plataforma.verificacao in that firm by the whole path (the version in force,
-- the model, the cost charged, the queue of approval when the firm's mode asks for one) with a fixed phrase and
-- nothing of a client; never inside the request. The job carries no firm (an operator enqueues for none): the row
-- names it. At aal2, audited. Returns the check's id.
create or replace function admin.ai_check(p_firm uuid)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if not exists (select 1 from core.firms f where f.id = p_firm) then
    raise exception 'firm_not_found' using errcode = 'P0002';
  end if;
  if exists (select 1 from ai.checks c where c.org_id = p_firm and c.status = 'waiting') then
    raise exception 'check_waiting' using errcode = '55000';
  end if;
  insert into ai.checks (org_id, requested_by) values (p_firm, auth.uid()) returning id into v_id;
  perform private.enqueue('ai.check', v_id::text, null, '{}'::jsonb);
  perform private.record_audit('admin.ai_check', p_firm, 'ai_check', v_id::text, '{}'::jsonb);
  return v_id;
end
$$;
