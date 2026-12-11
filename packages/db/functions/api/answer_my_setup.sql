-- A person answers their own setup (parity ID-029): finished, or set aside; what is still owed shows in the bell. The
-- WhatsApp is required whatever they answer (the owner, 2026-11-14): the home opens the setup while it is missing
-- (api.my_viewer). On the record once. Returns changed or unchanged.
create or replace function api.answer_my_setup() returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  uid uuid := auth.uid();
  v_id uuid;
begin
  if uid is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  update core.memberships set setup_answered_at = now()
  where user_id = uid and org_id = firm and setup_answered_at is null
  returning id into v_id;
  if v_id is null then
    return 'unchanged';
  end if;
  perform private.setup_refresh(firm);
  perform private.record_audit('core.my_setup_answered', firm, 'person', uid::text, '{}'::jsonb);
  return 'changed';
end
$$;
