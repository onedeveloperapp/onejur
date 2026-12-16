-- Makes a segment, or changes one in use (parity MK-029): its name (spaces folded, 3 to 80 characters, not the name of
-- another in use) and its filters, kept with no empty filter. For who makes segments, once the firm accepted the
-- marketing term (private.segment_guard). On the record with how many filters, never who is in it. Answers its id.
create or replace function api.segment_save(p_segment uuid, p_name text, p_filters jsonb) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.segment_guard();
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_filters jsonb;
  v_id uuid;
begin
  if char_length(v_name) not between 3 and 80 or v_name ~ '[[:cntrl:]]' then
    raise exception 'name_invalid' using errcode = '22023';
  end if;
  if p_filters is null or jsonb_typeof(p_filters) <> 'object' then
    raise exception 'filters_invalid' using errcode = '22023';
  end if;
  v_filters := (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
                from jsonb_each(p_filters) e
                where e.value not in ('null'::jsonb, '[]'::jsonb));
  if not private.segment_filters_ok(firm, v_filters) then
    raise exception 'filters_invalid' using errcode = '22023';
  end if;
  begin
    if p_segment is null then
      insert into mkt.segments (org_id, name, filters, created_by, updated_by)
      values (firm, v_name, v_filters, auth.uid(), auth.uid())
      returning id into v_id;
      perform private.record_audit('mkt.segment_created', firm, 'segment', v_id::text,
        jsonb_build_object('filters', (select count(*) from jsonb_object_keys(v_filters) k where k <> 'area')));
    else
      update mkt.segments s set name = v_name, filters = v_filters, updated_by = auth.uid(), updated_at = now()
      where s.id = p_segment and s.org_id = firm and s.archived_at is null
      returning s.id into v_id;
      if v_id is null then
        raise exception 'segment_not_found' using errcode = 'P0002';
      end if;
      perform private.record_audit('mkt.segment_changed', firm, 'segment', v_id::text,
        jsonb_build_object('filters', (select count(*) from jsonb_object_keys(v_filters) k where k <> 'area')));
    end if;
  exception when unique_violation then
    raise exception 'name_taken' using errcode = '23505';
  end;
  return v_id;
end
$$;
