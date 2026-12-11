-- What the brand's card shows (parity ID-032): the firm's logo with the state of its file (reserved while its measure
-- runs, stored, or rejected with why) and its size, the colour OneJur read of it, the firm's colour and where it came
-- from, and whether whoever reads may change them (who manages the firm account). Read under the policies of whoever
-- reads: a person of another firm, or with the second factor due, reads nothing.
create or replace function api.firm_brand_view()
returns table (
  logo_file_id uuid,
  logo_state text,
  logo_reason text,
  logo_width integer,
  logo_height integer,
  logo_color text,
  color text,
  color_from text,
  can_edit boolean
)
language sql stable
as $$
  select b.logo_file_id, f.state, f.rejected_reason, f.width, f.height, b.logo_color, b.color, b.color_from,
    coalesce(private.firm_role() in ('owner', 'admin'), false)
  from core.firms fm
  left join core.firm_brands b on b.org_id = fm.id
  left join docs.files f on f.id = b.logo_file_id
  where fm.id = (select private.firm())
$$;
