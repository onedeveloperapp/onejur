-- Who cares for a case (parity TR-037; the field of the case of F3, chosen on the case's Tasks card from F11): a person
-- still of the firm, or nobody, chosen by who works the case (sócio, advogado, controladoria) or who decides for the
-- firm. The case's next POP steps of "who cares for the case" go to them; the tasks already made keep their owners. On
-- the case's timeline and the trail. Returns who it is now.
create or replace function api.case_responsible_set(p_case uuid, p_user uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.task_actor();
  c cases.cases;
begin
  if not (private.decides() or coalesce(private.firm_function()::text, '') in ('socio', 'advogado', 'controladoria')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into c from cases.cases x where x.id = p_case and x.org_id = firm for update;
  if not found then
    raise exception 'case_not_found' using errcode = 'P0002';
  end if;
  if p_user is not null and not exists (select 1 from core.memberships m where m.org_id = firm and m.user_id = p_user) then
    raise exception 'owner' using errcode = '22023';
  end if;
  if c.responsible_id is distinct from p_user then
    update cases.cases set responsible_id = p_user, updated_at = now() where id = c.id;
    perform private.record_event('case', c.id::text, firm, 'case.responsible', jsonb_build_object('to', p_user));
    perform private.record_audit('work.case_responsible_set', firm, 'case', c.id::text, '{}'::jsonb);
  end if;
  return p_user;
end
$$;
