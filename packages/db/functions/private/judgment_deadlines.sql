-- The deadlines a decision opens (parity TB-040; sentenca-v1, acordo-v1): from a sentence, the embargos and the
-- appeal of the lawsuit's kind (the recurso inominado in the small-claims court, the apelação in the civil court); from
-- the homologation of a settlement, only the embargos; from a judgment of appeal, the embargos and the extraordinary
-- appeals the rule opens. Each act once per publication, counted from the publication's day by the court's calendar,
-- and confirmed as the firm lets OneJur. Returns how many were written.
create or replace function private.judgment_deadlines(p_fact uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  f lawsuits.facts;
  l lawsuits.lawsuits;
  p lawsuits.publications;
  v_acts text[];
  v_id uuid;
  n int := 0;
  a text;
begin
  select * into f from lawsuits.facts x where x.id = p_fact and x.status = 'kept'
    and x.kind in ('sentenca', 'acordo', 'acordao');
  if not found or f.publication_id is null then
    return 0;
  end if;
  select * into l from lawsuits.lawsuits x where x.id = f.lawsuit_id;
  select * into p from lawsuits.publications x where x.id = f.publication_id;
  v_acts := case
    when f.kind = 'acordo' then array['embargos_declaracao']
    when f.kind = 'sentenca' and coalesce(l.kind, 'juizado') = 'juizado' then array['embargos_declaracao', 'recurso_inominado']
    when f.kind = 'sentenca' then array['embargos_declaracao', 'apelacao']
    when coalesce(l.kind, 'juizado') = 'juizado' then array['embargos_declaracao', 'recurso_extraordinario']
    else array['embargos_declaracao', 'recurso_especial', 'recurso_extraordinario'] end;
  foreach a in array v_acts loop
    if exists (select 1 from lawsuits.deadlines d where d.publication_id = p.id and d.act = a
               and d.status <> 'cancelled') then
      continue;
    end if;
    insert into lawsuits.deadlines (org_id, lawsuit_id, case_id, publication_id, act, title, days, counting, trigger,
      start_on, origin)
    select f.org_id, f.lawsuit_id, f.case_id, p.id, ac.slug, ac.name, ac.days, ac.counting, 'publication',
           p.available_on, 'judgment'
    from ref.deadline_acts ac where ac.slug = a and ac.active
    returning id into v_id;
    if v_id is not null then
      n := n + 1;
      perform private.enqueue('lawsuits.deadline_count', v_id::text, f.org_id);
      perform private.record_work('lawsuits.publication_deadline', f.org_id, f.case_id, 'deadline', v_id::text);
    end if;
    v_id := null;
  end loop;
  -- The publication's own deadline is now these: nothing else waits for a person to count it.
  update lawsuits.publications set deadline_settled_at = coalesce(deadline_settled_at, now()) where id = p.id and n > 0;
  perform private.attention_close('lawsuits.publication_no_deadline', f.org_id, 'publication', p.id::text);
  return n;
end
$$;
