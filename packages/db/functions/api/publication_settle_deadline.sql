-- A publication of a deadline (or of a hearing) that opened none is settled by a person (parity TB-043, TB-056): linked
-- to a deadline of its lawsuit already kept, or said to need none ("Já está resolvida"), with why.
create or replace function api.publication_settle_deadline(p_publication uuid, p_deadline uuid, p_reason text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  p lawsuits.publications;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  select * into p from lawsuits.publications x where x.id = p_publication and x.org_id = firm for update;
  if not found then
    raise exception 'publication_not_found' using errcode = 'P0002';
  end if;
  if p_deadline is not null then
    update lawsuits.deadlines set publication_id = p.id, updated_at = now()
    where id = p_deadline and org_id = firm and lawsuit_id = p.lawsuit_id and publication_id is null
      and status <> 'cancelled';
    if not found then
      raise exception 'deadline_not_linkable' using errcode = '22023';
    end if;
  elsif char_length(v_reason) not between 4 and 300 then
    raise exception 'settle_reason' using errcode = '22023';
  end if;
  update lawsuits.publications set deadline_settled_at = now(), deadline_settled_by = auth.uid() where id = p.id;
  perform private.attention_close('lawsuits.publication_no_deadline', firm, 'publication', p.id::text);
  perform private.attention_close('lawsuits.publication_no_hearing', firm, 'publication', p.id::text);
  perform private.record_audit('lawsuits.publication_deadline_settled', firm, 'publication', p.id::text,
    jsonb_build_object('linked', p_deadline is not null));
end
$$;
