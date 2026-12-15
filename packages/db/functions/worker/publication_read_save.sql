-- Keeps OneJur's one reading of a publication (parity TB-024 to TB-027) and acts on it as the firm lets: a triage the
-- AI is sure of becomes the publication's where the firm lets OneJur triage and no person triaged it yet; anything
-- else waits for a person. What follows a triage (the acknowledgement owed, the deadline the rule accepted) follows
-- OneJur's as it follows a person's. What already passed of a lawsuit's history (D31) never asks a person to triage
-- it: OneJur's reading stays beside it. Returns the outcome.
create or replace function worker.publication_read_save(p_publication uuid, p_reading jsonb) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p lawsuits.publications;
  v_failure text := nullif(p_reading ->> 'failure', '');
  v_category text := p_reading #>> '{triage,categoria}';
  v_sure boolean := coalesce(p_reading #>> '{triage,certeza}', '') = 'alta';
begin
  select * into p from lawsuits.publications x where x.id = p_publication for update;
  if not found or p.read_status not in ('waiting', 'reading') then
    return 'not_due';
  end if;
  insert into lawsuits.publication_readings as r (publication_id, org_id, triage, deadline, hearing, action, runs, failure)
  values (p.id, p.org_id, p_reading -> 'triage', p_reading -> 'deadline', p_reading -> 'hearing', p_reading -> 'action',
          coalesce(array(select x::uuid from jsonb_array_elements_text(coalesce(p_reading -> 'runs', '[]'::jsonb)) x),
                   '{}'::uuid[]),
          case when v_failure ~ '^[a-z_]{2,40}$' then v_failure end)
  on conflict (publication_id) do update set
    triage = coalesce(excluded.triage, r.triage), deadline = coalesce(excluded.deadline, r.deadline),
    hearing = coalesce(excluded.hearing, r.hearing), action = coalesce(excluded.action, r.action),
    runs = r.runs || excluded.runs, failure = excluded.failure, read_at = now();
  update lawsuits.publications
  set read_status = case when v_failure is null then 'read' else 'failed' end,
      urgent = urgent or coalesce((p_reading #>> '{triage,urgente}')::boolean, false)
  where id = p.id;
  if p.category is null and v_sure
     and v_category in ('prazo', 'audiencia', 'decisao', 'pagamento', 'ciencia', 'outro')
     and (select m.mode from private.autonomy_mode(p.org_id, 'publication_triage') m) = 'auto' then
    perform private.publication_triaged(p.id, v_category, 'platform');
    return 'triaged';
  end if;
  if p.category is not null then
    -- A person triaged it before the reading ended: what follows their triage reads it now.
    perform private.publication_deadline_from_reading(p.id);
    perform private.publication_hearing_from_reading(p.id);
    return 'read';
  end if;
  if p.origin = 'history' and p.deadline_settled_at is not null then
    return 'read';
  end if;
  perform private.attention_open('lawsuits.publication_triage', p.org_id, 'publication', p.id::text, p.case_id);
  return 'to_triage';
end
$$;
