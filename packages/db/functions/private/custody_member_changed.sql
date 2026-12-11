-- A lawyer who leaves the firm, or stops being one of its lawyers (a sócio or an advogado), ends every custody of theirs
-- in it at once (parity ID-059, ID-060). Skipped when the firm or the person's account is going: their connections go
-- with it.
create or replace function private.custody_member_changed() returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c record;
begin
  if tg_op = 'UPDATE' and (new.firm_function in ('socio', 'advogado') or old.firm_function not in ('socio', 'advogado')) then
    return null;
  end if;
  if not exists (select 1 from core.firms f where f.id = old.org_id)
     or not exists (select 1 from core.profiles p where p.id = old.user_id) then
    return null;
  end if;
  for c in
    select x.id from core.connections x
    where x.org_id = old.org_id and x.owner_id = old.user_id and x.custody is not null and x.status <> 'disconnected'
  loop
    perform private.custody_end(c.id, case when tg_op = 'DELETE' then 'left_firm' else 'not_lawyer' end, null);
  end loop;
  return null;
end
$$;
