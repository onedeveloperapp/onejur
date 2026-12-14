-- The operator takes a day out of a court's forensic calendar (parity TB-108), audited with what it was.
create or replace function admin.calendar_day_remove(p_id uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  d ref.calendar_days;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  delete from ref.calendar_days x where x.id = p_id returning * into d;
  if d.id is null then
    raise exception 'day_not_found' using errcode = 'P0002';
  end if;
  perform private.record_audit('admin.calendar_day_removed', null, 'calendar_day', d.id::text,
    jsonb_build_object('court', d.court, 'day', d.day, 'kind', d.kind, 'label', d.label));
end
$$;
