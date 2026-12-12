-- A lawyer's way of meeting clients, all at once (parity AT-032, AT-057): p_data is {"minutos": 30, "intervalo": 0,
-- "forma": "call" | "video" | "office", "link": "https://..." (a video room's), "horarios": [{"dia": 1, "de": "08:00",
-- "ate": "12:00"}, ...]}, dia as extract(dow), times in Brasília. No hours: the assistant offers no meeting with them.
-- The lawyer changes their own; who manages the firm or a sócio, anybody's. Spans of one day never overlap.
create or replace function api.meeting_hours_save(p_user uuid, p_data jsonb) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_minutes int;
  v_gap int;
  v_mode text := coalesce(p_data ->> 'forma', 'call');
  v_link text := nullif(btrim(coalesce(p_data ->> 'link', '')), '');
  v_spans jsonb := coalesce(p_data -> 'horarios', '[]'::jsonb);
  s jsonb;
  v_count int := 0;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if not exists (select 1 from core.memberships m where m.org_id = firm and m.user_id = p_user
                 and m.firm_function in ('socio', 'advogado')) then
    raise exception 'lawyer_not_found' using errcode = 'P0002';
  end if;
  if p_user <> auth.uid() and not private.attendant_manager() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  begin
    v_minutes := coalesce((p_data ->> 'minutos')::int, 30);
    v_gap := coalesce((p_data ->> 'intervalo')::int, 0);
  exception when others then
    raise exception 'meeting_hours_invalid' using errcode = '22023';
  end;
  if jsonb_typeof(v_spans) <> 'array' or jsonb_array_length(v_spans) > 21
     or v_minutes not in (15, 20, 30, 45, 60, 90) or v_gap not in (0, 5, 10, 15, 20, 30, 45, 60)
     or v_mode not in ('call', 'video', 'office') then
    raise exception 'meeting_hours_invalid' using errcode = '22023';
  end if;
  if v_mode = 'video' and (v_link is null or v_link !~ '^https://[^\s]+$' or char_length(v_link) > 300) then
    raise exception 'video_link_invalid' using errcode = '22023';
  end if;
  for s in select * from jsonb_array_elements(v_spans) loop
    if coalesce(s ->> 'dia', '') !~ '^[0-6]$' or coalesce(s ->> 'de', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or coalesce(s ->> 'ate', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or (s ->> 'de')::time >= (s ->> 'ate')::time
       or (s ->> 'ate')::time - (s ->> 'de')::time < make_interval(mins => v_minutes) then
      raise exception 'meeting_hours_invalid' using errcode = '22023';
    end if;
  end loop;
  if exists (select 1 from jsonb_array_elements(v_spans) a, jsonb_array_elements(v_spans) b
             where a <> b and a ->> 'dia' = b ->> 'dia'
               and (a ->> 'de')::time < (b ->> 'ate')::time and (b ->> 'de')::time < (a ->> 'ate')::time) then
    raise exception 'meeting_hours_overlap' using errcode = '22023';
  end if;
  insert into work.meeting_settings (org_id, user_id, minutes, gap, mode, video_link, updated_by)
  values (firm, p_user, v_minutes, v_gap, v_mode, case when v_mode = 'video' then v_link end, auth.uid())
  on conflict (org_id, user_id) do update
  set minutes = excluded.minutes, gap = excluded.gap, mode = excluded.mode, video_link = excluded.video_link,
      updated_by = auth.uid(), updated_at = now();
  delete from work.meeting_hours h where h.org_id = firm and h.user_id = p_user;
  insert into work.meeting_hours (org_id, user_id, weekday, starts, ends)
  select firm, p_user, (x ->> 'dia')::smallint, (x ->> 'de')::time, (x ->> 'ate')::time
  from jsonb_array_elements(v_spans) x;
  get diagnostics v_count = row_count;
  perform private.record_audit('work.meeting_hours_saved', firm, 'person', p_user::text,
    jsonb_build_object('spans', v_count, 'mode', v_mode));
  return v_count;
end
$$;
