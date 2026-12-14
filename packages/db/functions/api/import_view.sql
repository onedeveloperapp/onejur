-- The import of a portfolio, as its screen reads it at once (parity CA-086 to CA-088): whether the person may bring
-- one, the limits (the setting import), the courts a lawsuit's number may name, the areas a line may go to (the firm's
-- own and the area of each module it has) and the firm's latest batches with how their lines stand.
create or replace function api.import_view()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'can', coalesce(private.firm_function() in ('socio', 'advogado', 'controladoria'), false)
           and current_setting('app.visit', true) is distinct from 'on',
    'limits', jsonb_build_object(
      'max_rows', coalesce(((select private.knobs()) -> 'import' ->> 'max_rows')::int, 20000),
      'rows_per_call', coalesce(((select private.knobs()) -> 'import' ->> 'rows_per_call')::int, 200),
      'oldest_filed_on', coalesce((select private.knobs()) -> 'import' ->> 'oldest_filed_on', '1990-01-01'),
      'days_kept', coalesce(((select private.knobs()) -> 'import' ->> 'days_kept')::int, 7)),
    'courts', (select coalesce(jsonb_agg(jsonb_build_object('acronym', c.acronym, 'segment', c.cnj_segment,
                                                            'code', c.cnj_code) order by c.acronym), '[]'::jsonb)
               from ref.courts c),
    'areas', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'law_area', a.law_area,
                                                           'module_key', l.module_key) order by a.created_at, a.name),
                              '[]'::jsonb)
              from core.firm_areas a left join ref.law_areas l on l.key = a.law_area
              where a.org_id = me.org_id and a.removed_at is null
                and (l.module_key is null or exists (
                  select 1 from core.firm_modules m where m.org_id = a.org_id and m.module_key = l.module_key))),
    'batches', (select coalesce(jsonb_agg(x.b order by x.created_at desc), '[]'::jsonb)
                from (select b.created_at, jsonb_build_object(
                        'id', b.id, 'state', b.state, 'source', b.source, 'file_name', b.file_name,
                        'rows_total', b.rows_total, 'created_at', b.created_at, 'committed_at', b.committed_at,
                        'done_at', b.done_at, 'reverted_at', b.reverted_at, 'expires_at', b.expires_at,
                        'mine', b.created_by = auth.uid(),
                        'by', (select p.display_name from core.profiles p where p.id = b.created_by),
                        'counts', private.import_counts(b.id)) as b
                      from ops.import_batches b
                      where b.org_id = me.org_id and b.kind = 'portfolio'
                      order by b.created_at desc
                      limit 10) x))
  from core.memberships me
  where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
$$;
