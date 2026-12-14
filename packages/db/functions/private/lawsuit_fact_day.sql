-- The day a fact of a lawsuit happened, as the court published it: its publication's day, or when OneJur kept it.
create or replace function private.lawsuit_fact_day(p_fact uuid) returns date
language sql stable security definer set search_path = ''
as $$
  select coalesce(p.available_on, (f.created_at at time zone 'America/Sao_Paulo')::date)
  from lawsuits.facts f left join lawsuits.publications p on p.id = f.publication_id
  where f.id = p_fact
$$;
