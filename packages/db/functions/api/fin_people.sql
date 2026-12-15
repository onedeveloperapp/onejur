-- The firm's people and the level each reads the books at (FI-001), for the card "Quem vê os livros": to who reads the
-- books; who decides is said as such and configures always.
drop function if exists api.fin_people();
create or replace function api.fin_people()
returns table (user_id uuid, name text, firm_function core.firm_function, decides boolean, level text)
language sql stable security definer set search_path = ''
as $$
  select m.user_id, coalesce(p.display_name, ''), m.firm_function,
    m.firm_function = 'socio'
      or (m.role in ('owner', 'admin')
          and not exists (select 1 from core.memberships s where s.org_id = m.org_id and s.firm_function = 'socio')),
    case
      when m.firm_function = 'socio'
        or (m.role in ('owner', 'admin')
            and not exists (select 1 from core.memberships s where s.org_id = m.org_id and s.firm_function = 'socio'))
        then 'configure'
      else coalesce(a.level, 'costs')
    end
  from core.memberships m
  join core.profiles p on p.id = m.user_id
  left join fin.access a on a.org_id = m.org_id and a.user_id = m.user_id
  where m.org_id = private.firm() and private.aal_ok() and private.finance_reads()
  order by p.display_name nulls last
$$;
