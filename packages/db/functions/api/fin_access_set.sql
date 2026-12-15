-- Who decides for the firm gives a person of the firm the level they read the books at (FI-001), at aal2, never to
-- themself and never to who decides (who always configures); before and after on the record, never anything more.
create or replace function api.fin_access_set(p_user uuid, p_level text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('configure', false);
  prior text;
  target record;
begin
  if not private.decides() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_level is null or p_level not in ('none', 'costs', 'view', 'operate', 'configure') then
    raise exception 'level' using errcode = '22023';
  end if;
  if p_user = auth.uid() then
    raise exception 'own_access' using errcode = '22023';
  end if;
  select m.role, m.firm_function into target from core.memberships m where m.org_id = firm and m.user_id = p_user;
  if not found then
    raise exception 'not_member' using errcode = 'P0002';
  end if;
  if target.firm_function = 'socio'
     or (target.role in ('owner', 'admin')
         and not exists (select 1 from core.memberships s where s.org_id = firm and s.firm_function = 'socio')) then
    raise exception 'decides_always' using errcode = '22023';
  end if;
  select a.level into prior from fin.access a where a.org_id = firm and a.user_id = p_user;
  insert into fin.access (org_id, user_id, level, granted_by)
  values (firm, p_user, p_level, auth.uid())
  on conflict (org_id, user_id) do update set level = excluded.level, granted_by = excluded.granted_by,
    granted_at = now();
  perform private.record_audit('fin.access_set', firm, 'person', p_user::text,
    jsonb_build_object('before', coalesce(prior, 'costs'), 'after', p_level));
end
$$;
