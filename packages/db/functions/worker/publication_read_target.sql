-- What OneJur's reading of a publication reads (parity TB-024 to TB-027): the court's words and what the DJEN says of
-- them, the category a person already gave it, whether it has a lawsuit of the firm (only then what it asks is read),
-- and the acts a term is usually set for; whether it already passed (a lawsuit's history entered resolved, D31), when
-- no deadline nor hearing is read of it. Marks it as being read. Null once read, or for one gone.
create or replace function worker.publication_read_target(p_publication uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p lawsuits.publications;
begin
  select * into p from lawsuits.publications x where x.id = p_publication for update;
  if not found or p.read_status not in ('waiting', 'reading') then
    return null;
  end if;
  update lawsuits.publications set read_status = 'reading' where id = p.id;
  return jsonb_build_object(
    'org_id', p.org_id, 'court', p.court, 'kind', p.kind, 'document_type', p.document_type,
    'class_name', p.class_name, 'body', p.body, 'category', p.category, 'has_lawsuit', p.lawsuit_id is not null,
    'origin', p.origin, 'available_on', p.available_on,
    'settled', p.origin = 'history' and p.deadline_settled_at is not null,
    'acts', coalesce((select jsonb_agg(jsonb_build_object('code', a.slug, 'name', a.name, 'days', a.days)
                                       order by a.position)
                      from ref.deadline_acts a where a.active), '[]'::jsonb));
end
$$;
