-- The receipt of a lawsuit's filing (parity TB-079, TB-021, TB-022): the number the court gave, valid by its check
-- digits and of the lawsuit's court, the day (never ahead of today; an earlier day only when the lawyer says the
-- lawsuit was filed before the case was in OneJur) and the receipt's file when there is one. The lawsuit becomes filed;
-- the case goes to court once no lawsuit of it is still planned, as OneJur's step; the client is told by the process
-- notices. A package that may be at the court is never filed twice: the receipt is of the lawsuit, once.
create or replace function api.filing_receipt(p_lawsuit uuid, p_number text, p_day date, p_file uuid, p_before boolean)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  l lawsuits.lawsuits;
  k filing.packages;
  v_number text := regexp_replace(coalesce(p_number, ''), '[^0-9]', '', 'g');
  v_id uuid;
begin
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit and x.org_id = firm for update;
  if not found then
    raise exception 'lawsuit_not_found' using errcode = 'P0002';
  end if;
  if l.status <> 'planned' then
    raise exception 'lawsuit_not_planned' using errcode = '22023';
  end if;
  if not private.cnj_ok(v_number) then
    raise exception 'receipt_number' using errcode = '22023';
  end if;
  if not exists (select 1 from ref.courts r where r.acronym = l.court
                 and r.cnj_segment = substr(v_number, 14, 1) and r.cnj_code = substr(v_number, 15, 2)) then
    raise exception 'receipt_court' using errcode = '22023';
  end if;
  if exists (select 1 from lawsuits.lawsuits x where x.org_id = firm and x.cnj = v_number and x.id <> l.id) then
    raise exception 'receipt_number_taken' using errcode = '23505';
  end if;
  if p_day is null or p_day > private.brasilia_today() then
    raise exception 'receipt_day' using errcode = '22023';
  end if;
  if not coalesce(p_before, false) and p_day < (l.created_at at time zone 'America/Sao_Paulo')::date then
    raise exception 'receipt_day_before' using errcode = '22023';
  end if;
  if p_file is not null and not exists (select 1 from docs.files f where f.id = p_file and f.org_id = firm
                                        and f.state = 'stored') then
    raise exception 'receipt_file' using errcode = '22023';
  end if;
  select * into k from filing.packages x where x.lawsuit_id = l.id and x.status <> 'cancelled';
  insert into filing.receipts (org_id, lawsuit_id, package_id, number, filed_on, file_id, before_platform, recorded_by)
  values (firm, l.id, k.id, v_number, p_day, p_file, coalesce(p_before, false), auth.uid())
  returning id into v_id;
  update lawsuits.lawsuits set status = 'filed', cnj = v_number, filed_on = p_day where id = l.id;
  if k.id is not null then
    perform private.attention_close('filing.package_ready', firm, 'package', k.id::text);
    perform private.attention_close('filing.package_problem', firm, 'package', k.id::text);
  end if;
  -- The case goes to court once none of its lawsuits is still planned (TB-022), as OneJur's step.
  if not exists (select 1 from lawsuits.lawsuits x where x.case_id = l.case_id and x.status = 'planned') then
    update cases.cases set stage = 'filed' where id = l.case_id and stage not in ('filed', 'closed', 'refused');
  end if;
  perform private.record_audit('filing.receipt', firm, 'lawsuit', l.id::text,
    jsonb_build_object('before', coalesce(p_before, false), 'file', p_file is not null));
  perform private.record_event('case', l.case_id::text, firm, 'case.lawsuit_filed',
    jsonb_build_object('number', v_number, 'day', p_day));
  perform private.enqueue('msg.client_notice', l.case_id::text, firm);
  perform private.enqueue('cases.state', l.case_id::text, firm);
  return v_id;
end
$$;
