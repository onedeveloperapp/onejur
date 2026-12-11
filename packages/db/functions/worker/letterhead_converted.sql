-- What came of copying the firm's paper (parity ID-033, IA-062), applied in the transaction that ends the job of
-- core.letterhead_convert, after the paper's own measure (worker.file_measured): ready with the paper (a stored file of
-- the purpose letterhead_paper) and its measure, or failed with why OneJur could not. Only while the letterhead still
-- waits converting from the same file: a copy that finishes after the firm sent another letterhead, or removed it, is
-- stale, and the paper it made is taken back at once. A ready paper opens the line core.letterhead_confirm for who
-- manages the firm, and goes on the record of what OneJur did; the bell of who sent the letterhead says either outcome.
-- The paper is then read for what it says of the firm, while the firm's record lacks any of it (parity ID-023).
-- Answers ready, failed or stale.
create or replace function worker.letterhead_converted(
  p_org uuid,
  p_source uuid,
  p_paper_file uuid,
  p_paper jsonb,
  p_problem text
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  l core.firm_letterheads;
  f docs.files;
  v_read uuid;
begin
  select * into l from core.firm_letterheads x where x.org_id = p_org for update;
  if not found or l.source_file_id <> p_source or l.state <> 'converting' then
    if p_paper_file is not null then
      update docs.files set take_back_at = now() where id = p_paper_file and state = 'stored';
      perform private.enqueue('docs.take_back_upload', p_paper_file::text, p_org, '{}'::jsonb, now());
    end if;
    return 'stale';
  end if;

  if p_problem is not null then
    update core.firm_letterheads set state = 'failed', problem = p_problem, updated_at = now() where org_id = p_org;
    if l.updated_by is not null then
      perform private.notify(l.updated_by, p_org, 'core.letterhead', 'identidade.notice_letterhead_failed',
        format('letterhead:%s:failed', p_source), '{}'::jsonb, '/settings/escritorio');
    end if;
    return 'failed';
  end if;

  select * into f from docs.files x where x.id = p_paper_file and x.org_id = p_org;
  if not found or f.state <> 'stored' or f.purpose <> 'letterhead_paper' then
    raise exception 'paper_not_stored' using errcode = '22023';
  end if;
  if p_paper is null or jsonb_typeof(p_paper) <> 'object' then
    raise exception 'paper_invalid' using errcode = '22023';
  end if;
  update core.firm_letterheads
  set state = 'ready', paper_file_id = f.id, paper = p_paper, converted_at = now(), updated_at = now()
  where org_id = p_org;
  perform private.record_work('core.letterhead_copied', p_org, null, 'firm', p_org::text);
  if not exists (
    select 1 from core.firm_profile p
    where p.org_id = p_org
      and num_nulls(p.postal_code, p.email, p.phone, p.society_uf, p.cnpj) = 0
  ) then
    insert into ai.document_reads (org_id, file_id, reading, requested_by)
    values (p_org, f.id, 'firm_paper', (
      select m.user_id from core.memberships m where m.org_id = p_org and m.user_id = l.updated_by))
    returning id into v_read;
    perform private.enqueue('ai.document_read', v_read::text, p_org, '{}'::jsonb, now());
  end if;
  perform private.attention_open('core.letterhead_confirm', p_org, 'letterhead', p_org::text);
  if l.updated_by is not null then
    perform private.notify(l.updated_by, p_org, 'core.letterhead', 'identidade.notice_letterhead_ready',
      format('letterhead:%s:ready', p_source), '{}'::jsonb, '/settings/escritorio');
  end if;
  return 'ready';
end
$$;
