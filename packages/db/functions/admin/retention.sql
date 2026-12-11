-- What OneJur keeps and for how long, for the operator's console (parity OP-042): each class with its term in months
-- and days (none: kept until one is set), what happens at its end, the basis, when it was last swept and how much left
-- in thirty days.
create or replace function admin.retention()
returns table (
  class text,
  name text,
  months int,
  days int,
  action text,
  basis text,
  last_at timestamptz,
  erased int
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return query
  select p.class, p.name,
    nullif((extract(year from t.keep) * 12 + extract(month from t.keep))::int, 0),
    nullif(extract(day from t.keep)::int, 0),
    p.action, p.basis,
    (select max(r.at) from ops.retention_runs r where r.class = p.class),
    (select coalesce(sum(r.erased), 0)::int from ops.retention_runs r
     where r.class = p.class and r.at > now() - interval '30 days')
  from ops.retention_policies p
  cross join lateral (
    select coalesce(p.keep, make_interval(days => (private.knobs() ->> p.setting)::int)) as keep
  ) t
  order by p.name;
end
$$;
