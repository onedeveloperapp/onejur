-- A lawyer says they are aware of a publication (parity TB-024): the one it was addressed to, or who triages. Once.
create or replace function api.publication_ack(p_publication uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  p lawsuits.publications;
begin
  select * into p from lawsuits.publications x where x.id = p_publication and x.org_id = firm for update;
  if not found then
    raise exception 'publication_not_found' using errcode = 'P0002';
  end if;
  if p.acked_at is not null then
    return;
  end if;
  if p.category is null then
    raise exception 'publication_not_triaged' using errcode = '22023';
  end if;
  update lawsuits.publications set ack_owed = false, acked_by = auth.uid(), acked_at = now() where id = p.id;
  perform private.attention_close('lawsuits.publication_ack', firm, 'publication', p.id::text);
  perform private.record_audit('lawsuits.publication_acked', firm, 'publication', p.id::text, '{}'::jsonb);
end
$$;
