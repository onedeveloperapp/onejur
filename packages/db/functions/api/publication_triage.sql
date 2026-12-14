-- A person triages a publication (parity TB-024, TB-031): the category is theirs, over what OneJur said; what follows a
-- triage follows it. A publication already triaged by a person is triaged again only by changing the category.
create or replace function api.publication_triage(p_publication uuid, p_category text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  p lawsuits.publications;
begin
  if p_category is null or p_category not in ('prazo', 'audiencia', 'decisao', 'pagamento', 'ciencia', 'outro') then
    raise exception 'category_unknown' using errcode = '22023';
  end if;
  select * into p from lawsuits.publications x where x.id = p_publication and x.org_id = firm for update;
  if not found then
    raise exception 'publication_not_found' using errcode = 'P0002';
  end if;
  if p.triaged_by = 'person' and p.category = p_category then
    return;
  end if;
  perform private.publication_triaged(p.id, p_category, 'person');
  perform private.record_audit('lawsuits.publication_triaged', firm, 'publication', p.id::text,
    jsonb_build_object('category', p_category, 'over', p.triaged_by));
  -- A deadline or a hearing the reading never looked for (it read another category) is read now.
  if (p_category = 'prazo' and not exists (select 1 from lawsuits.publication_readings r
                                           where r.publication_id = p.id and r.deadline is not null))
     or (p_category = 'audiencia' and not exists (select 1 from lawsuits.publication_readings r
                                                  where r.publication_id = p.id and r.hearing is not null)) then
    update lawsuits.publications set read_status = 'waiting' where id = p.id and read_status not in ('waiting', 'reading');
    perform private.enqueue('lawsuits.publication_read', p.id::text, firm);
  end if;
end
$$;
