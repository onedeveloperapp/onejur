-- What reading a publication's outcome reads (parity TB-063 to TB-066): a publication of a lawsuit of the firm,
-- triaged as a decision, a payment or a notice, not read for its outcome yet: its words and what the DJEN says of them.
create or replace function worker.outcome_target(p_publication uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('org_id', p.org_id, 'body', p.body, 'document_type', p.document_type,
    'category', p.category)
  from lawsuits.publications p
  where p.id = p_publication and p.lawsuit_id is not null and p.active and p.outcome_read_at is null
    and p.category in ('decisao', 'pagamento', 'ciencia')
$$;
