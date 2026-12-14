-- The operator says a court's calendar of a year was checked against the court's own act (parity TB-108, TB-A05).
create or replace function admin.calendar_year_check(p_court text, p_year int, p_source_url text, p_note text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if not exists (select 1 from ref.courts c where c.acronym = p_court) or p_year not between 2020 and 2100
     or coalesce(p_source_url, '') !~ '^https://' then
    raise exception 'year_invalid' using errcode = '22023';
  end if;
  insert into ref.calendar_years (court, year, checked_on, source_url, note, updated_by)
  values (p_court, p_year, private.brasilia_today(), p_source_url, nullif(btrim(coalesce(p_note, '')), ''), auth.uid())
  on conflict (court, year) do update set checked_on = private.brasilia_today(), source_url = excluded.source_url,
    note = excluded.note, updated_by = auth.uid(), updated_at = now();
  perform private.record_audit('admin.calendar_year_checked', null, 'calendar_year', p_court || ':' || p_year::text,
    jsonb_build_object('source', p_source_url));
end
$$;
