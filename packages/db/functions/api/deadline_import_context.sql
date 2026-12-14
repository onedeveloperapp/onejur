-- What the import of the previous system's open deadlines decides each line by (parity TB-044): today in Brasília,
-- the acts a deadline's words may name, and, of the numbers given that the firm has, each lawsuit and its open
-- deadlines with the day each waits by (the day confirmed, or else the earlier of the rule's and the previous
-- system's). Read by who may bring a spreadsheet, never in a support visit; a thousand numbers a call at most. The
-- rule is the import's own (casos/views/deadline-import.ts): this only gives it what the firm has.
create or replace function api.deadline_import_context(p_cnjs text[]) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_firm uuid;
begin
  perform private.import_batch_writer(null);
  v_firm := private.firm();
  if coalesce(cardinality(p_cnjs), 0) > 1000 then
    raise exception 'too_many' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'today', private.brasilia_today(),
    'acts', (select coalesce(jsonb_agg(jsonb_build_object('slug', a.slug, 'name', a.name, 'days', a.days,
                                                          'counting', a.counting) order by a.position, a.slug),
                             '[]'::jsonb)
             from ref.deadline_acts a where a.active),
    'lawsuits', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'cnj', l.cnj, 'open', (
                   select coalesce(jsonb_agg(jsonb_build_object(
                            'id', d.id, 'title', d.title, 'act', d.act,
                            'day', coalesce(d.confirmed_on, least(d.due_on, d.previous_due_on)),
                            'brought', d.previous_due_on is not null) order by d.created_at, d.id), '[]'::jsonb)
                   from lawsuits.deadlines d
                   where d.lawsuit_id = l.id and d.org_id = l.org_id
                     and d.status in ('counting', 'to_confirm', 'open', 'review'))) order by l.cnj), '[]'::jsonb)
                 from lawsuits.lawsuits l
                 where l.org_id = v_firm and l.cnj = any (coalesce(p_cnjs, '{}'::text[])) and l.status <> 'planned'));
end
$$;
