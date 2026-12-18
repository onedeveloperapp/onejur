-- A sócio or an advogado takes an attachment out of a lawsuit (the user, 2026-12-17): the attachment goes, and its
-- file with it (taken back now: its row, then its bytes); the lawsuit's filing package is checked again, and built
-- again without it. Never while a filing of the lawsuit is under way at the court. On the record and on the case's
-- timeline.
create or replace function api.attachment_remove(p_attachment uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.piece_writer();
  a lawsuits.attachments;
begin
  select * into a from lawsuits.attachments x where x.id = p_attachment and x.org_id = firm for update;
  if not found then
    raise exception 'attachment_not_found' using errcode = 'P0002';
  end if;
  if exists (select 1 from filing.submissions s where s.lawsuit_id = a.lawsuit_id
             and s.state in ('reserved', 'sending', 'unknown', 'filed')) then
    raise exception 'piece_filing' using errcode = '22023';
  end if;
  delete from lawsuits.attachments where id = a.id;
  update docs.files set take_back_at = now() where id = a.file_id and state = 'stored';
  if found then
    perform private.enqueue('docs.take_back_upload', a.file_id::text, firm, '{}'::jsonb, now());
  end if;
  perform private.enqueue('filing.package_check', k.id::text, firm)
  from filing.packages k where k.lawsuit_id = a.lawsuit_id and k.status = 'built';
  perform private.record_audit('lawsuits.attachment_removed', firm, 'lawsuit', a.lawsuit_id::text,
    jsonb_build_object('attachment', a.id));
  perform private.record_event('case', a.case_id::text, firm, 'case.attachment_removed', '{}'::jsonb);
end
$$;
