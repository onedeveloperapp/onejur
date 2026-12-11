-- Who manages the firm account asks OneJur to write an area's script again (parity ID-036): after a failure, or with
-- their words on what to change. One writing per area: asking while OneJur writes keeps the newest words. Runs on
-- the interactive lane (core.area_script), never in the request. On the record with whether a change came, never its
-- words.
drop function if exists api.ask_area_script(uuid, text);
create or replace function api.ask_area_script(p_area uuid, p_change text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.script_manager();
  v_change text := nullif(btrim(regexp_replace(coalesce(p_change, ''), '\s+', ' ', 'g')), '');
begin
  if not private.own_area(v_firm, p_area) then
    raise exception 'area_not_found' using errcode = 'P0002';
  end if;
  if v_change is not null and (char_length(v_change) not between 2 and 1000 or v_change ~ '[[:cntrl:]]') then
    raise exception 'change_invalid' using errcode = '22023';
  end if;
  insert into core.area_script_writings as w (area_id, org_id, requested_change, asked_by)
  values (p_area, v_firm, v_change, auth.uid())
  on conflict (area_id) do update set
    requested_change = case when w.status = 'waiting' then coalesce(excluded.requested_change, w.requested_change)
                            else excluded.requested_change end,
    asked_by = excluded.asked_by, asked_at = now(), status = 'waiting', code = null, finished_at = null;
  perform private.enqueue('core.area_script', p_area::text, v_firm);
  perform private.record_audit('core.area_script_asked', v_firm, 'firm_area', p_area::text,
    jsonb_build_object('change', v_change is not null));
  return 'asked';
end
$$;
