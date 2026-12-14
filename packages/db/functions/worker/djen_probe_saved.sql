-- One look at the DJEN, kept thirty days (parity TB-015): whether it answered, in how long, what it saw. A DJEN that has
-- not answered for the hours of the setting is told to every firm that reads it, once, and the telling closes when it
-- answers again.
create or replace function worker.djen_probe_saved(p_court text, p_day date, p_ok boolean, p_ms int, p_items int,
  p_without_text int, p_systems jsonb, p_failure text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_hours int := coalesce(((select private.knobs()) ->> 'djen_down_hours')::int, 3);
  v_down boolean;
begin
  insert into ops.djen_probes (court, day, ok, ms, items, without_text, systems, failure)
  values (p_court, p_day, p_ok, p_ms, p_items, p_without_text, coalesce(p_systems, '{}'::jsonb),
          case when p_ok then null else left(coalesce(p_failure, 'failed'), 40) end);
  delete from ops.djen_probes where at < now() - interval '30 days';
  v_down := not exists (select 1 from ops.djen_probes p where p.ok and p.at > now() - make_interval(hours => v_hours))
            and (select count(*) from ops.djen_probes p where p.at > now() - make_interval(hours => v_hours)) >= 2;
  if v_down then
    perform private.attention_open('lawsuits.djen_down', r.org_id, 'djen', 'djen', null, null, null, null, null,
      jsonb_build_object('since', (select min(p.at) from ops.djen_probes p
                                   where not p.ok and p.at > now() - make_interval(hours => v_hours))))
    from (select distinct d.org_id from lawsuits.djen_reads d) r;
  elsif p_ok then
    perform private.attention_close('lawsuits.djen_down', r.org_id, 'djen', 'djen')
    from (select distinct d.org_id from lawsuits.djen_reads d) r;
  end if;
  return case when v_down then 'down' when p_ok then 'ok' else 'failed' end;
end
$$;
