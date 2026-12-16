-- The people of a segment in use, for the spreadsheet the firm takes to its own marketing tools (parity MK-031), with
-- only the columns the person chose, in their order: nome, primeiro_nome, email, telefone, cidade, uf, idade,
-- profissao, origem (the channels' keys), area (the areas' names), tipo_caso (the kinds' names) and resultado (the
-- outcomes' keys). OneJur never sends a campaign from it. For who makes segments, once the firm accepted the marketing
-- term, at aal2, never in a support visit (private.segment_guard); within segments.exports_daily a day of Brasília per
-- person and segments.export_most people a file. Put on the record before the rows are answered: which segment, how
-- many people and which columns, never who. Answers the rows by name, how many and how many exports are left today.
create or replace function api.segment_export(p_segment uuid, p_columns text[]) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.segment_guard();
  knobs jsonb := coalesce((select private.knobs()) -> 'segments', '{}'::jsonb);
  per_day int := greatest(coalesce((knobs ->> 'exports_daily')::int, 20), 1);
  most int := least(greatest(coalesce((knobs ->> 'export_most')::int, 20000), 1), 100000);
  all_columns text[] := array['nome', 'primeiro_nome', 'email', 'telefone', 'cidade', 'uf', 'idade', 'profissao',
                              'origem', 'area', 'tipo_caso', 'resultado'];
  v_columns text[];
  s mkt.segments;
  taken int;
  total int;
  answer jsonb;
begin
  select * into s from mkt.segments x where x.id = p_segment and x.org_id = firm;
  if not found or s.archived_at is not null then
    raise exception 'segment_not_found' using errcode = 'P0002';
  end if;
  if not private.segment_filters_ok(firm, s.filters) then
    raise exception 'filters_invalid' using errcode = '22023';
  end if;
  -- The columns as chosen, each once, in the order chosen.
  v_columns := array(select c from unnest(coalesce(p_columns, '{}'::text[])) with ordinality u (c, n)
                     where c = any (all_columns)
                     group by c order by min(n));
  if cardinality(v_columns) = 0 or cardinality(v_columns) <> cardinality(coalesce(p_columns, '{}'::text[])) then
    raise exception 'columns_invalid' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('segment_export:' || auth.uid()::text, 0));
  select count(*)::int into taken from ops.audit_events a
  where a.org_id = firm and a.actor_id = auth.uid() and a.action = 'mkt.segment_exported'
    and a.created_at >= private.brasilia_start(private.brasilia_today());
  if taken >= per_day then
    raise exception 'daily_limit' using errcode = '54000', detail = per_day::text;
  end if;
  select count(*)::int into total from private.segment_people(firm, s.filters);
  if total > most then
    raise exception 'too_many' using errcode = '54000', detail = most::text;
  end if;
  if total = 0 then
    raise exception 'empty' using errcode = '22023';
  end if;
  perform private.record_audit('mkt.segment_exported', firm, 'segment', s.id::text,
    jsonb_build_object('people', total, 'columns', to_jsonb(v_columns)));
  with kinds as (
    select t ->> 'key' as key, min(t ->> 'name') as name
    from core.firm_areas a, jsonb_array_elements(private.gestao_area_types(a.id)) t
    where a.org_id = firm
    group by t ->> 'key'
  ),
  rows as (
    select p.full_name, p.id, jsonb_build_object(
             'nome', p.full_name,
             'primeiro_nome', split_part(btrim(p.full_name), ' ', 1),
             'email', p.email,
             'telefone', p.phone,
             'cidade', nullif(btrim(p.city), ''),
             'uf', p.uf,
             'idade', f.age,
             'profissao', nullif(btrim(p.profession), ''),
             'origem', to_jsonb(f.channels),
             'area', (select to_jsonb(array_agg(a.name order by lower(a.name)))
                      from core.firm_areas a where a.id = any (f.areas)),
             'tipo_caso', (select to_jsonb(array_agg(coalesce(k.name, t) order by coalesce(k.name, t)))
                           from unnest(f.case_types) t left join kinds k on k.key = t),
             'resultado', to_jsonb(f.outcomes)) - array(select c from unnest(all_columns) c
                                                       where not c = any (v_columns)) as line
    from private.segment_people(firm, s.filters) q
    join private.segment_facts(firm, nullif(s.filters ->> 'area', '')::uuid) f on f.person_id = q.person_id
    join core.people p on p.id = q.person_id
  )
  select coalesce(jsonb_agg(r.line order by lower(r.full_name), r.id), '[]'::jsonb) into answer from rows r;
  return jsonb_build_object('name', s.name, 'columns', to_jsonb(v_columns), 'rows', answer, 'count', total,
    'left', greatest(per_day - taken - 1, 0));
end
$$;
