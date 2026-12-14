-- The counts of an X-ray and, for a firm's setup, the areas they tell, or why there are none (parity TB-035); the
-- X-rays older than a day are forgotten.
drop function if exists worker.xray_saved(uuid, jsonb, text);
create or replace function worker.xray_saved(p_id uuid, p_counts jsonb, p_failure text, p_areas jsonb default null)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update ops.djen_xrays set state = case when p_counts is null then 'failed' else 'read' end, counts = p_counts,
    areas = case when p_counts is not null and org_id is not null and jsonb_typeof(p_areas) = 'array' then p_areas end,
    failure = case when p_counts is null then left(coalesce(p_failure, 'failed'), 40) end, read_at = now()
  where id = p_id and state = 'asked';
  delete from ops.djen_xrays where asked_at < now() - interval '1 day';
  return case when p_counts is null then 'failed' else 'read' end;
end
$$;
