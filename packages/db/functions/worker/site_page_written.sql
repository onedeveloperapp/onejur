-- What OneJur wrote of a page of the firm's site (parity MK-056, MK-057; site.page_write), mended by the copy rules and
-- checked by the OAB's rule, kept in the transaction that ends the job, only for what it was asked (p_asked_at,
-- p_rewrite_at; a request since is written again). p_output {content {heading, lead, blocks, summary}, findings,
-- title, description}: the title and the description are kept only where OneJur keeps them, and never one another
-- page has; null when the AI never wrote it: the page says so and the hourly net asks again six hours later. On
-- OneJur's ledger. Answers what it did.
create or replace function worker.site_page_written(p_page uuid, p_asked_at timestamptz, p_rewrite_at timestamptz,
                                                    p_output jsonb, p_run uuid default null) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p site.site_pages;
  v_content jsonb := p_output -> 'content';
  v_findings jsonb := p_output -> 'findings';
  v_title text := regexp_replace(btrim(coalesce(p_output ->> 'title', '')), '\s+', ' ', 'g');
  v_description text := regexp_replace(btrim(coalesce(p_output ->> 'description', '')), '\s+', ' ', 'g');
  v_head boolean;
begin
  select * into p from site.site_pages x where x.id = p_page for update;
  if not found or p.gone_at is not null then
    return 'gone';
  end if;
  if p.asked_at is distinct from p_asked_at or p.rewrite_at is distinct from p_rewrite_at then
    return 'stale';
  end if;
  if p_output is null then
    update site.site_pages set content_state = 'failed', updated_at = now() where id = p.id;
    perform private.site_attention(p.org_id);
    return 'failed';
  end if;
  if jsonb_typeof(v_content) is distinct from 'object'
     or char_length(btrim(coalesce(v_content ->> 'heading', ''))) not between 1 and 140
     or jsonb_typeof(v_content -> 'blocks') is distinct from 'array'
     or jsonb_array_length(v_content -> 'blocks') not between 1 and 12
     or octet_length(v_content::text) > 40000 or v_content::text ~ '[—–]'
     or exists (select 1 from jsonb_array_elements(v_content -> 'blocks') b
                where jsonb_typeof(b) <> 'object' or coalesce(b ->> 'key', '') !~ '^[a-z0-9_-]{1,40}$'
                   or coalesce(b ->> 'kind', '') not in ('text', 'steps', 'questions'))
     or jsonb_typeof(v_findings) is distinct from 'array' or octet_length(v_findings::text) > 16000 then
    raise exception 'output_invalid' using errcode = '22023';
  end if;
  v_head := p.head_by = 'onejur'
    and char_length(v_title) between 1 and 60 and v_title !~ '[[:cntrl:]]'
    and char_length(v_description) between 1 and 155 and v_description !~ '[[:cntrl:]]'
    and not exists (select 1 from site.site_pages o where o.org_id = p.org_id and o.id <> p.id and o.gone_at is null
                    and (lower(o.title) = lower(v_title) or lower(o.description) = lower(v_description)));
  update site.site_pages
  set content = v_content, findings = v_findings, content_state = 'written', written_at = now(), run_id = p_run,
      rewrite_block = null, rewrite_request = null, rewrite_by = null, rewrite_at = null,
      title = case when v_head then v_title else title end,
      description = case when v_head then v_description else description end,
      updated_at = now()
  where id = p.id;
  perform private.record_work('site.page_written', p.org_id, null, 'site_page', p.id::text);
  perform private.site_changed(p.org_id);
  perform private.site_stage_sync(p.org_id);
  perform private.site_attention(p.org_id);
  return 'written';
end
$$;
