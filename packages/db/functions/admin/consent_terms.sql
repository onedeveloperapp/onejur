-- The legal texts as the console lists them (parity OP-024): every kind, with each version published, newest first, and
-- how many people have accepted it.
create or replace function admin.consent_terms()
returns table (
  key text, name text, asked boolean, id uuid, version int, title text, body text, published_at timestamptz,
  published_by_name text, retired_at timestamptz, accepted int
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return query
    select k.key, k.name, k.asked, t.id, t.version, t.title, t.body, t.published_at, p.display_name, t.retired_at,
      (select count(*)::int from core.consent_acceptances a where a.term_id = t.id and a.revoked_at is null)
    from ref.consent_kinds k
    left join core.consent_terms t on t.key = k.key
    left join core.profiles p on p.id = t.published_by
    order by k.position, t.version desc;
end
$$;
