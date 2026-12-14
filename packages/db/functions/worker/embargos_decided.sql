-- The decision of the embargos reopens the term of the appeal (parity TB-040; embargos-v1): the appeal of the latest
-- sentence or judgment of appeal of the lawsuit is counted again from this publication, the one counted before it
-- cancelled with the reason, when nobody did it yet. Returns how many were written.
create or replace function worker.embargos_decided(p_publication uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p lawsuits.publications;
  l lawsuits.lawsuits;
  v_act text;
  v_id uuid;
begin
  select * into p from lawsuits.publications x where x.id = p_publication;
  if p.lawsuit_id is null then
    return 0;
  end if;
  select * into l from lawsuits.lawsuits x where x.id = p.lawsuit_id;
  select d.act into v_act from lawsuits.deadlines d
  where d.lawsuit_id = l.id and d.origin = 'judgment' and d.act in ('recurso_inominado', 'apelacao', 'recurso_especial',
    'recurso_extraordinario') order by d.created_at desc limit 1;
  if v_act is null or exists (select 1 from lawsuits.deadlines d where d.publication_id = p.id and d.act = v_act) then
    return 0;
  end if;
  update lawsuits.deadlines set status = 'cancelled', done_reason = 'Reaberto pela decisão dos embargos.',
    done_at = now(), updated_at = now()
  where lawsuit_id = l.id and act = v_act and origin = 'judgment' and status in ('counting', 'to_confirm', 'open');
  perform private.deadline_lines(d.id) from lawsuits.deadlines d
  where d.lawsuit_id = l.id and d.act = v_act and d.status = 'cancelled' and d.done_at > now() - interval '1 minute';
  insert into lawsuits.deadlines (org_id, lawsuit_id, case_id, publication_id, act, title, days, counting, trigger,
    start_on, origin)
  select l.org_id, l.id, l.case_id, p.id, ac.slug, ac.name, ac.days, ac.counting, 'publication', p.available_on,
         'judgment'
  from ref.deadline_acts ac where ac.slug = v_act and ac.active
  returning id into v_id;
  if v_id is null then
    return 0;
  end if;
  perform private.enqueue('lawsuits.deadline_count', v_id::text, l.org_id);
  return 1;
end
$$;
