-- The days of a court's forensic calendar in a year (parity TB-108): closed, partial or suspended, with its label and
-- reach, and the year's check.
create or replace function admin.calendar_days(p_court text, p_year int) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'year', (select jsonb_build_object('checked_on', y.checked_on, 'source_url', y.source_url, 'note', y.note)
             from ref.calendar_years y where y.court = p_court and y.year = p_year),
    'days', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'day', d.day, 'kind', d.kind, 'label', d.label,
                                                          'comarcas', to_jsonb(d.comarcas)) order by d.day, d.label)
                      from ref.calendar_days d where d.court = p_court and extract(year from d.day) = p_year),
                     '[]'::jsonb));
end
$$;
