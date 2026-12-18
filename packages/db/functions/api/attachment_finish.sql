-- The bytes of a lawyer's attachment reached their address (the user, 2026-12-17): it is the lawsuit's, after the
-- ones it has, named by the lawyer's words or by the file's name; the worker measures it, and once kept the lawsuit's
-- filing package takes it (worker.file_measured asks the package's check again). Only the sócio or advogado who
-- reserved the file, for a planned lawsuit with no filing under way; a second call returns the same attachment. On the
-- record and on the case's timeline. Returns the attachment. The lawsuit is read with no lock of its own (the user,
-- 2026-12-18: a finish waited past the web's lock_timeout while the worker built the lawsuit's package): two
-- finishes at once take the next places in turn, the unique place telling them apart.
create or replace function api.attachment_finish(p_lawsuit uuid, p_file uuid, p_label text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.piece_writer();
  l lawsuits.lawsuits;
  f docs.files;
  v_id uuid;
  v_label text;
begin
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit and x.org_id = firm;
  if not found then
    raise exception 'lawsuit_not_found' using errcode = 'P0002';
  end if;
  select * into f from docs.files x
  where x.id = p_file and x.org_id = firm and x.purpose = 'lawsuit_attachment' and x.uploaded_by = auth.uid()
  for update;
  if not found then
    raise exception 'file_not_found' using errcode = 'P0002';
  end if;
  select a.id into v_id from lawsuits.attachments a where a.file_id = f.id;
  if v_id is not null then
    return v_id;
  end if;
  if l.status <> 'planned' then
    raise exception 'lawsuit_not_planned' using errcode = '22023';
  end if;
  if exists (select 1 from filing.submissions s where s.lawsuit_id = l.id
             and s.state in ('reserved', 'sending', 'unknown', 'filed')) then
    raise exception 'piece_filing' using errcode = '22023';
  end if;
  if f.state = 'rejected' or (f.state = 'reserved' and f.reserved_until <= now()) then
    raise exception 'reservation_expired' using errcode = '22023';
  end if;
  -- The lawyer's words, else the file's name without its extension.
  v_label := left(btrim(regexp_replace(coalesce(nullif(btrim(coalesce(p_label, '')), ''),
                                                 regexp_replace(f.name, '\.[A-Za-z0-9]{1,5}$', '')),
                                        '[[:cntrl:]]', ' ', 'g')), 120);
  if v_label = '' then
    v_label := 'Anexo';
  end if;
  for attempt in 1..3 loop
    begin
      insert into lawsuits.attachments (org_id, case_id, lawsuit_id, file_id, label, position, sent_by)
      values (firm, l.case_id, l.id, f.id, v_label,
              coalesce((select max(a.position) from lawsuits.attachments a where a.lawsuit_id = l.id), 0) + 1,
              auth.uid())
      returning id into v_id;
      exit;
    exception when unique_violation then
      -- Another finish took the place first: the next one, once it is seen.
      if attempt = 3 then
        raise;
      end if;
    end;
  end loop;
  if f.state = 'reserved' then
    update docs.files set finished_at = coalesce(finished_at, now()) where id = f.id;
    perform private.enqueue('docs.file_measure', f.id::text, f.org_id, '{}'::jsonb, now());
  end if;
  perform private.record_audit('lawsuits.attachment_added', firm, 'lawsuit', l.id::text,
    jsonb_build_object('attachment', v_id, 'mime', f.mime));
  perform private.record_event('case', l.case_id::text, firm, 'case.attachment_added', '{}'::jsonb);
  return v_id;
end
$$;
