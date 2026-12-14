-- The deadline a publication of a deadline opens (parity TB-026, TB-043): once it is triaged as one and has a lawsuit
-- of the firm, the term the rule accepted of OneJur's reading is written and counted, where the firm lets OneJur take
-- it (publication_deadline); otherwise, or with nothing accepted, the publication waits for a person to count it or to
-- link it to a deadline already kept. A reading still to come leaves it as it is.
create or replace function private.publication_deadline_from_reading(p_publication uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p lawsuits.publications;
  r lawsuits.publication_readings;
  a jsonb;
  v_id uuid;
begin
  select * into p from lawsuits.publications x where x.id = p_publication;
  if p.category is distinct from 'prazo' or p.lawsuit_id is null or p.deadline_settled_at is not null or not p.active
     or exists (select 1 from lawsuits.deadlines d where d.publication_id = p.id and d.status <> 'cancelled') then
    perform private.attention_close('lawsuits.publication_no_deadline', p.org_id, 'publication', p.id::text);
    return;
  end if;
  select * into r from lawsuits.publication_readings x where x.publication_id = p.id;
  if r.publication_id is null or p.read_status in ('waiting', 'reading') then
    return;
  end if;
  a := r.deadline -> 'accepted';
  if jsonb_typeof(a) = 'object' and (select m.mode from private.autonomy_mode(p.org_id, 'publication_deadline') m) = 'auto'
     and (a ->> 'days')::int between 1 and 365 then
    insert into lawsuits.deadlines (org_id, lawsuit_id, case_id, publication_id, act, title, days, counting, trigger,
      start_on, origin)
    select p.org_id, p.lawsuit_id, l.case_id, p.id, ac.slug,
           coalesce(ac.name, 'Prazo da publicação'), (a ->> 'days')::int,
           case when a ->> 'counting' = 'calendar' then 'calendar' else 'business' end, 'publication',
           p.available_on, 'publication'
    from lawsuits.lawsuits l
    left join ref.deadline_acts ac on ac.slug = a ->> 'act' and ac.active
    where l.id = p.lawsuit_id
    returning id into v_id;
    perform private.record_work('lawsuits.publication_deadline', p.org_id, p.case_id, 'deadline', v_id::text);
    perform private.enqueue('lawsuits.deadline_count', v_id::text, p.org_id);
    perform private.attention_close('lawsuits.publication_no_deadline', p.org_id, 'publication', p.id::text);
    return;
  end if;
  perform private.attention_open('lawsuits.publication_no_deadline', p.org_id, 'publication', p.id::text, p.case_id,
    null, null, null, null, jsonb_build_object('code', coalesce(r.deadline ->> 'code', 'not_read')));
end
$$;
