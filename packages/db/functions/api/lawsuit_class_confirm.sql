-- A lawyer confirms, or writes, the class and the subject of a lawsuit of an area (parity TB-019): kept for the area,
-- the type of case and the kind, so the next lawsuit of the kind takes them with no question.
create or replace function api.lawsuit_class_confirm(p_lawsuit uuid, p_class text, p_subject text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado']::core.firm_function[]);
  l lawsuits.lawsuits;
  c cases.cases;
  v_class text := btrim(coalesce(p_class, ''));
  v_subject text := btrim(coalesce(p_subject, ''));
begin
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit and x.org_id = firm for update;
  if not found or l.status <> 'planned' then
    raise exception 'lawsuit_not_found' using errcode = 'P0002';
  end if;
  select * into c from cases.cases x where x.id = l.case_id;
  if c.area_id is null then
    raise exception 'lawsuit_not_area' using errcode = '22023';
  end if;
  if char_length(v_class) not between 3 and 80 or char_length(v_subject) not between 3 and 300 then
    raise exception 'class_invalid' using errcode = '22023';
  end if;
  update lawsuits.lawsuits set class_name = v_class, subject = v_subject,
    class_by = case when v_class = l.class_name and v_subject = coalesce(l.subject, '') then class_by else 'person' end,
    class_confirmed_at = now(), class_confirmed_by = auth.uid(), updated_at = now()
  where id = l.id;
  insert into filing.case_type_filings (org_id, area_id, case_type, kind, class_name, subject, confirmed_by)
  values (firm, c.area_id, coalesce(c.case_type, ''), coalesce(l.kind, 'juizado'), v_class, v_subject, auth.uid())
  on conflict (org_id, area_id, case_type, kind) do update set class_name = excluded.class_name,
    subject = excluded.subject, confirmed_by = excluded.confirmed_by, confirmed_at = now();
  perform private.attention_close('lawsuits.class_confirm', firm, 'lawsuit', l.id::text);
  perform private.record_audit('lawsuits.class_confirmed', firm, 'lawsuit', l.id::text, '{}'::jsonb);
  perform private.enqueue('filing.package_check', k.id::text, firm)
  from filing.packages k where k.lawsuit_id = l.id and k.status = 'built';
end
$$;
