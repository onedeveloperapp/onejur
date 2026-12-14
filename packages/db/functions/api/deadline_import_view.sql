-- The import of the previous system's open deadlines, as its part of /casos/importar reads it at once (parity
-- TB-044): whether the person may bring a spreadsheet (as who brings the portfolio), how many lines one takes, how many
-- deadlines brought still wait for who looks after the deadlines, and the firm's latest spreadsheets of deadlines with
-- how their lines came out, counted to who brought each.
create or replace function api.deadline_import_view()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'can', coalesce(private.firm_function() in ('socio', 'advogado', 'controladoria'), false)
           and current_setting('app.visit', true) is distinct from 'on',
    'max_lines', 1000,
    'waiting', (select count(*) from lawsuits.deadlines d
                where d.org_id = me.org_id and d.previous_due_on is not null
                  and d.status in ('counting', 'to_confirm', 'review')),
    'batches', (select coalesce(jsonb_agg(x.b order by x.created_at desc), '[]'::jsonb)
                from (select b.created_at, jsonb_build_object(
                        'id', b.id, 'source', b.source, 'file_name', b.file_name, 'created_at', b.created_at,
                        'mine', b.created_by = auth.uid(),
                        'by', (select p.display_name from core.profiles p where p.id = b.created_by),
                        'counts', private.deadline_import_counts(b.id)) as b
                      from ops.import_batches b
                      where b.org_id = me.org_id and b.kind = 'deadlines'
                      order by b.created_at desc
                      limit 10) x))
  from core.memberships me
  where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
$$;
