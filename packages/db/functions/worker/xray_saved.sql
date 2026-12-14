-- The counts of an X-ray, or why there are none (parity TB-035); the X-rays older than a day are forgotten.
create or replace function worker.xray_saved(p_id uuid, p_counts jsonb, p_failure text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update ops.djen_xrays set state = case when p_counts is null then 'failed' else 'read' end, counts = p_counts,
    failure = case when p_counts is null then left(coalesce(p_failure, 'failed'), 40) end, read_at = now()
  where id = p_id and state = 'asked';
  delete from ops.djen_xrays where asked_at < now() - interval '1 day';
  return case when p_counts is null then 'failed' else 'read' end;
end
$$;
