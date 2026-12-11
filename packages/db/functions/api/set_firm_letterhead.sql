-- Who manages the firm account gives the firm's letterhead (parity ID-033, IA-062): a file of the firm, of the purpose
-- letterhead (the Word document or the PDF it writes on), sent and not rejected (one still being measured is taken: the
-- copy waits for its measure). OneJur copies its paper on the worker (core.letterhead_convert, on the render lane) and
-- the letterhead waits there, converting, until the paper is ready or OneJur says why it could not; a paper confirmed
-- before is confirmed no more. The files it replaces (the letterhead sent before and its paper) are taken back at once
-- (docs.take_back_upload): their rows first, their bytes after. Never in a support visit; on the record. Returns set or
-- unchanged.
create or replace function api.set_firm_letterhead(p_file uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_role core.firm_role := private.firm_role();
  f docs.files;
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
  select * into f from docs.files x where x.id = p_file and x.org_id = v_firm for update;
  if not found or f.deleted_at is not null or f.purpose <> 'letterhead' then
    raise exception 'file_not_found' using errcode = 'P0002';
  end if;
  if f.state = 'rejected' then
    raise exception 'file_rejected' using errcode = '22023';
  end if;
  if f.state = 'reserved' and f.finished_at is null then
    raise exception 'file_not_sent' using errcode = '22023';
  end if;

  select * into l from core.firm_letterheads x where x.org_id = v_firm for update;
  if l.source_file_id = f.id then
    return 'unchanged';
  end if;
  insert into core.firm_letterheads as t (org_id, source_file_id, state, updated_by)
  values (v_firm, f.id, 'converting', auth.uid())
  on conflict (org_id) do update set
    source_file_id = excluded.source_file_id,
    state = 'converting',
    problem = null,
    paper_file_id = null,
    paper = null,
    converted_at = null,
    confirmed_at = null,
    confirmed_by = null,
    updated_by = excluded.updated_by,
    updated_at = now();

  foreach v_old in array array_remove(array[l.source_file_id, l.paper_file_id], null) loop
    update docs.files set take_back_at = now() where id = v_old and state = 'stored';
    perform private.enqueue('docs.take_back_upload', v_old::text, v_firm, '{}'::jsonb, now());
  end loop;
  perform private.attention_close('core.letterhead_confirm', v_firm, 'letterhead', v_firm::text);
  perform private.enqueue('core.letterhead_convert', v_firm::text, v_firm, '{}'::jsonb, now());
  perform private.record_audit('core.letterhead_set', v_firm, 'firm', v_firm::text,
    jsonb_build_object('file', f.id, 'replaced', l.source_file_id is not null));
  return 'set';
end
$$;
