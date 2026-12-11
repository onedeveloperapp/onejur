-- The requests of people to delete their accounts, for the operator's console (parity OP-A18): the open ones first, by
-- the day they must be answered, then the last twenty closed. Who asked, while the account exists, the firm and
-- whether it would go with them.
create or replace function admin.data_requests()
returns table (
  id uuid,
  user_id uuid,
  name text,
  email text,
  firm_id uuid,
  firm_name text,
  goes boolean,
  note text,
  state text,
  asked_at timestamptz,
  due_at timestamptz,
  closed_at timestamptz,
  answer text
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return query
  select q.id, q.user_id, p.display_name, lower(u.email)::text, f.id, f.name,
    f.id is not null and (select count(*) from core.memberships x where x.org_id = f.id) = 1,
    q.note, q.state, q.asked_at, q.due_at, q.closed_at, q.answer
  from (
    (select * from core.person_data_requests x where x.state = 'open')
    union all
    (select * from core.person_data_requests x where x.state in ('declined', 'done') order by x.closed_at desc limit 20)
  ) q
  left join auth.users u on u.id = q.user_id
  left join core.profiles p on p.id = q.user_id
  left join core.memberships m on m.user_id = q.user_id
  left join core.firms f on f.id = m.org_id
  order by q.state <> 'open', case when q.state = 'open' then q.due_at end, q.closed_at desc;
end
$$;
