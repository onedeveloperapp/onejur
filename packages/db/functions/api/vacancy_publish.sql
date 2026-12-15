-- Who manages the selection publishes a draft (parity TR-067, TR-068): the server read its criteria in this very
-- transaction and ran the rule vaga-v1 on each again; what the rule said comes as p_checks ([{id, factor}], one per
-- criterion of the vacancy, no other) with the rule's version, and is kept with each criterion. A vacancy with no
-- criterion, or with one the rule flags, does not open (the vacancy's own text may say it is affirmative, never a
-- criterion). It opens with its public link, a core.access_links row of purpose vacancy whose token is kept as it is
-- because the firm publishes it. Answers the token. On the record.
create or replace function api.vacancy_publish(p_vacancy uuid, p_rule text, p_checks jsonb) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.hiring_guard();
  v work.vacancies;
  v_token text := translate(rtrim(encode(extensions.gen_random_bytes(24), 'base64'), '='), '+/', '-_');
  v_link uuid;
  flagged int;
begin
  select * into v from work.vacancies x where x.id = p_vacancy and x.org_id = firm for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v.status <> 'draft' then
    raise exception 'not_draft' using errcode = '22023';
  end if;
  if coalesce(p_rule, '') !~ '^vaga-v[0-9]+$' then
    raise exception 'rule_invalid' using errcode = '22023';
  end if;
  if not exists (select 1 from work.vacancy_criteria c where c.vacancy_id = v.id) then
    raise exception 'criteria_missing' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p_checks, 'null'::jsonb)) <> 'array'
     or exists (
       select 1 from jsonb_array_elements(p_checks) x
       where jsonb_typeof(x) <> 'object' or coalesce(x ->> 'factor', '') !~ '^([a-z_]{2,40})?$')
     or (select count(distinct x ->> 'id') from jsonb_array_elements(p_checks) x) <> jsonb_array_length(p_checks)
     or exists (
       select 1 from work.vacancy_criteria c
       where c.vacancy_id = v.id and not exists (
         select 1 from jsonb_array_elements(p_checks) x where x ->> 'id' = c.id::text))
     or (select count(*) from work.vacancy_criteria c where c.vacancy_id = v.id) <> jsonb_array_length(p_checks) then
    raise exception 'criteria_changed' using errcode = '22023';
  end if;
  update work.vacancy_criteria c
  set factor = nullif(x ->> 'factor', ''), rule_version = p_rule
  from jsonb_array_elements(p_checks) x
  where c.vacancy_id = v.id and c.id::text = x ->> 'id';
  select count(*) into flagged from work.vacancy_criteria c where c.vacancy_id = v.id and c.factor is not null;
  if flagged > 0 then
    raise exception 'protected_criterion' using errcode = '22023';
  end if;
  insert into core.access_links (org_id, purpose, token_hash, token, subject_type, subject_id, created_by)
  values (firm, 'vacancy', sha256(convert_to(v_token, 'UTF8')), v_token, 'vacancy', v.id::text, auth.uid())
  returning id into v_link;
  update work.vacancies
  set status = 'open', link_id = v_link, rule_version = p_rule, opened_at = now(), opened_by = auth.uid(),
      updated_at = now()
  where id = v.id;
  perform private.record_audit('work.vacancy_published', firm, 'vacancy', v.id::text,
    jsonb_build_object('rule', p_rule, 'criteria', jsonb_array_length(p_checks)));
  return v_token;
end
$$;
