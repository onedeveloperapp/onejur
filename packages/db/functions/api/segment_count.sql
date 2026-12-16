-- How many people a segment's filters hold now (parity MK-029), for the count the panel shows while the segment is
-- made: for who makes segments, once the firm accepted the marketing term. What the screen says in its words is
-- answered, never raised: not_allowed, term_missing and filters_invalid.
create or replace function api.segment_count(p_filters jsonb) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.segment_manager();
begin
  if firm is null then
    return jsonb_build_object('ok', false, 'code', 'not_allowed');
  end if;
  if not (private.marketing_term(firm) ->> 'accepted')::boolean then
    return jsonb_build_object('ok', false, 'code', 'term_missing');
  end if;
  if not private.segment_filters_ok(firm, p_filters) then
    return jsonb_build_object('ok', false, 'code', 'filters_invalid');
  end if;
  return jsonb_build_object('ok', true, 'count', (select count(*) from private.segment_people(firm, p_filters)));
end
$$;
