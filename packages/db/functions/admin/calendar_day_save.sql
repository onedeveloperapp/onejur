-- The operator writes a day of a court's forensic calendar (parity TB-108): configuration is data, audited; a
-- deadline whose count reads the day is counted again at once (private.calendar_day_recount).
create or replace function admin.calendar_day_save(p_court text, p_day date, p_kind text, p_label text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if not exists (select 1 from ref.courts c where c.acronym = p_court) or p_day is null
     or p_kind not in ('closed', 'partial', 'suspended') or char_length(btrim(coalesce(p_label, ''))) not between 2 and 120 then
    raise exception 'day_invalid' using errcode = '22023';
  end if;
  insert into ref.calendar_days (court, day, kind, label, updated_by)
  values (p_court, p_day, p_kind, btrim(p_label), auth.uid())
  on conflict (court, day, kind, label) do update set updated_by = auth.uid(), updated_at = now()
  returning id into v_id;
  perform private.record_audit('admin.calendar_day_saved', null, 'calendar_day', v_id::text,
    jsonb_build_object('court', p_court, 'day', p_day, 'kind', p_kind));
  return v_id;
end
$$;
