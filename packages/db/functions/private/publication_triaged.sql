-- What follows the triage of a publication, by OneJur or by a person (parity TB-024): the category kept with who gave
-- it; the triage line closes; the acknowledgement is owed by the lawyer it was addressed to (never for what came of a
-- lawsuit's history); and a deadline publication gets the deadline the rule accepted of its reading, a hearing
-- publication the hearing.
create or replace function private.publication_triaged(p_publication uuid, p_category text, p_by text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p lawsuits.publications;
  v_hours int := coalesce(((select private.knobs()) ->> 'publication_ack_hours')::int, 24);
begin
  select * into p from lawsuits.publications x where x.id = p_publication for update;
  update lawsuits.publications
  set category = p_category, triaged_by = p_by,
      triaged_user = case when p_by = 'person' then auth.uid() end, triaged_at = now(),
      ack_owed = p.origin <> 'history' and p.acked_at is null
  where id = p.id;
  perform private.attention_close('lawsuits.publication_triage', p.org_id, 'publication', p.id::text);
  if p.origin <> 'history' and p.acked_at is null then
    perform private.attention_open('lawsuits.publication_ack', p.org_id, 'publication', p.id::text, p.case_id,
      p.ack_user, p.captured_at + make_interval(hours => v_hours));
  end if;
  if p_by = 'platform' then
    perform private.record_work('lawsuits.publication_triaged', p.org_id, p.case_id, 'publication', p.id::text);
  end if;
  if p.case_id is not null then
    perform private.record_event('case', p.case_id::text, p.org_id, 'case.publication_triaged',
      jsonb_build_object('category', p_category, 'alone', p_by = 'platform'));
  end if;
  perform private.publication_deadline_from_reading(p.id);
  perform private.publication_hearing_from_reading(p.id);
  -- What the court decided is read into facts of the lawsuit (TB-063).
  if p_category in ('decisao', 'pagamento', 'ciencia') and p.lawsuit_id is not null and p.outcome_read_at is null then
    perform private.enqueue('lawsuits.outcome_read', p.id::text, p.org_id);
  end if;
end
$$;
