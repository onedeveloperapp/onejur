-- A person's word about the firm's marketing (parity CA-099), registered by anyone of the firm: that they do not want it,
-- with how they said it (a call, a message, at the firm), or that they want it again. The word on their own link is
-- the link's. On the record with how, never the person's data. Never in a support visit. Returns what changed.
drop function if exists api.set_person_marketing(uuid, boolean, text);
create or replace function api.set_person_marketing(p_person uuid, p_off boolean, p_how text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_at timestamptz;
begin
  if auth.uid() is null or v_firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  select p.marketing_off_at into v_at from core.people p where p.id = p_person and p.org_id = v_firm for update;
  if not found then
    raise exception 'person_not_found' using errcode = 'P0002';
  end if;
  if p_off then
    if p_how is null or p_how not in ('phone', 'message', 'in_person') then
      raise exception 'how_required' using errcode = '22023';
    end if;
    if v_at is not null then
      return 'unchanged';
    end if;
    update core.people set marketing_off_at = now(), marketing_off_how = p_how, marketing_off_by = auth.uid(),
      updated_at = now()
      where id = p_person;
    perform private.record_audit('core.person_marketing_off', v_firm, 'person', p_person::text,
      jsonb_build_object('how', p_how));
    return 'off';
  end if;
  if v_at is null then
    return 'unchanged';
  end if;
  update core.people set marketing_off_at = null, marketing_off_how = null, marketing_off_by = null, updated_at = now()
    where id = p_person;
  perform private.record_audit('core.person_marketing_on', v_firm, 'person', p_person::text, '{}'::jsonb);
  return 'on';
end
$$;
