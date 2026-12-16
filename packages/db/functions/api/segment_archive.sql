-- Archives a segment in use with its reason (3 to 300 characters), or brings an archived one back (parity MK-029): an
-- archived segment leaves the list of those in use and is no longer exported; its filters and the exports made stay
-- on the record. Brought back, it takes its place again unless another in use has its name. For who makes segments,
-- not in a support visit; archiving needs no accepted term, bringing back does (private.segment_guard). Answers what
-- changed.
create or replace function api.segment_archive(p_segment uuid, p_reason text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_reason text := regexp_replace(btrim(coalesce(p_reason, '')), '\s+', ' ', 'g');
  s mkt.segments;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if private.segment_manager() is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into s from mkt.segments x where x.id = p_segment and x.org_id = firm for update;
  if not found then
    raise exception 'segment_not_found' using errcode = 'P0002';
  end if;
  if p_reason is null then
    if s.archived_at is null then
      return 'unchanged';
    end if;
    perform private.segment_guard();
    begin
      update mkt.segments x set archived_at = null, archived_by = null, archived_reason = null, updated_at = now()
      where x.id = s.id;
    exception when unique_violation then
      raise exception 'name_taken' using errcode = '23505';
    end;
    perform private.record_audit('mkt.segment_restored', firm, 'segment', s.id::text, '{}'::jsonb);
    return 'restored';
  end if;
  if char_length(v_reason) not between 3 and 300 or v_reason ~ '[[:cntrl:]]' then
    raise exception 'reason_invalid' using errcode = '22023';
  end if;
  if s.archived_at is not null then
    return 'unchanged';
  end if;
  update mkt.segments x set archived_at = now(), archived_by = auth.uid(), archived_reason = v_reason,
    updated_at = now()
  where x.id = s.id;
  perform private.record_audit('mkt.segment_archived', firm, 'segment', s.id::text, '{}'::jsonb);
  return 'archived';
end
$$;
