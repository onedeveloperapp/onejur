-- What the letterhead's card shows (parity ID-033): the file the firm sent (its name, its type, and the state of its
-- measure), where OneJur's copy of its paper stands (converting, ready, failed with why), the paper and what OneJur
-- found in it (its pages, the text of a document taken out, the fonts the server wrote in another, and the measure of
-- its first page and of the others, which the page of example writes inside), whether it was
-- confirmed, and whether whoever reads may change it (who manages the firm account). Read under the policies of
-- whoever reads: a person of another firm, or with the second factor due, reads nothing.
create or replace function api.firm_letterhead_view()
returns table (
  source_file_id uuid,
  source_name text,
  source_mime text,
  source_state text,
  state text,
  problem text,
  paper_file_id uuid,
  paper jsonb,
  confirmed_at timestamptz,
  can_edit boolean
)
language sql stable
as $$
  select l.source_file_id, f.name, f.mime, f.state, l.state, l.problem, l.paper_file_id,
    case when l.paper is not null then jsonb_build_object(
      'kind', l.paper -> 'kind',
      'pages', l.paper -> 'pages',
      'stripped', l.paper -> 'stripped',
      'missing', coalesce(l.paper -> 'missing', '[]'::jsonb),
      'first', l.paper -> 'first',
      'rest', l.paper -> 'rest') end,
    l.confirmed_at,
    coalesce(private.firm_role() in ('owner', 'admin'), false)
  from core.firms fm
  left join core.firm_letterheads l on l.org_id = fm.id
  left join docs.files f on f.id = l.source_file_id
  where fm.id = (select private.firm())
$$;
