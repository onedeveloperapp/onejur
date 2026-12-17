-- The client's own word about the firm's marketing, on their link (parity CA-099; the owner, M7 of the plan: refusing
-- marketing is a right in plain sight, apart from the notices): "Não quero receber as novidades do escritório", or
-- wanting them again. It never touches the notices of their own lawsuit, which link_notices stops. Kept on the person
-- as said on the link, and on the record as the client's. Returns what changed: off, on or unchanged.
create or replace function api.link_marketing(p_token text, p_off boolean) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s cases.client_link_state := private.client_link_open(p_token);
  v_person uuid;
  v_at timestamptz;
begin
  select x.person_id into v_person from cases.parties x where x.id = s.party_id;
  select p.marketing_off_at into v_at from core.people p where p.id = v_person and p.org_id = s.org_id for update;
  if not found then
    raise exception 'person_not_found' using errcode = 'P0002';
  end if;
  if p_off then
    if v_at is not null then
      return 'unchanged';
    end if;
    update core.people set marketing_off_at = now(), marketing_off_how = 'link', marketing_off_by = null, updated_at = now()
      where id = v_person;
    perform private.record_audit('core.person_marketing_off', s.org_id, 'person', v_person::text,
      jsonb_build_object('how', 'link'));
    return 'off';
  end if;
  if v_at is null then
    return 'unchanged';
  end if;
  update core.people set marketing_off_at = null, marketing_off_how = null, marketing_off_by = null, updated_at = now()
    where id = v_person;
  perform private.record_audit('core.person_marketing_on', s.org_id, 'person', v_person::text, '{}'::jsonb);
  return 'on';
end
$$;
