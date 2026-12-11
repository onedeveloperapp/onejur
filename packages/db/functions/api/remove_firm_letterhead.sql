-- Who manages the firm account takes the letterhead away (parity ID-033): OneJur writes on plain paper again. The file
-- the firm sent and the paper OneJur copied are taken back at once (docs.take_back_upload), and the line
-- core.letterhead_confirm leaves; a copy under way finds nothing to finish. Never in a support visit; on the record.
-- Returns removed or unchanged.
create or replace function api.remove_firm_letterhead() returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_role core.firm_role := private.firm_role();
  l core.firm_letterheads;
  v_old uuid;
begin
  if auth.uid() is null or v_firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'in_visit' using errcode = '42501';
  end if;
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  delete from core.firm_letterheads x where x.org_id = v_firm returning * into l;
  if l.org_id is null then
    return 'unchanged';
  end if;
  foreach v_old in array array_remove(array[l.source_file_id, l.paper_file_id], null) loop
    update docs.files set take_back_at = now() where id = v_old and state = 'stored';
    perform private.enqueue('docs.take_back_upload', v_old::text, v_firm, '{}'::jsonb, now());
  end loop;
  perform private.attention_close('core.letterhead_confirm', v_firm, 'letterhead', v_firm::text);
  perform private.record_audit('core.letterhead_removed', v_firm, 'firm', v_firm::text,
    jsonb_build_object('was', l.state));
  return 'removed';
end
$$;
