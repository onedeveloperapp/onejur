-- Who manages the selection writes a vacancy (parity TR-067): its title, the bond the person would have (how they
-- would be paid), the books' cost centre, what the person does, its criteria in order and who interviews for it. Each
-- criterion comes with what the rule vaga-v1 (packages/rules, run by the server) said of it and the rule's version,
-- kept with it: a draft may hold a criterion the rule flags, said beside it, but never opens with one
-- (api.vacancy_publish). An open vacancy keeps its criteria (the marks are of them); a closed one does not change.
-- The interviewers are people of the firm; who stops interviewing stops seeing the vacancy. On the record.
-- p_fields: {title, bond, cost_center_id, about, rule, criteria: [{text, factor}], interviewers: [uuid]}.
create or replace function api.vacancy_save(p_vacancy uuid, p_fields jsonb) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.hiring_guard();
  existing work.vacancies;
  f jsonb := coalesce(p_fields, '{}'::jsonb);
  v_title text := btrim(regexp_replace(coalesce(f ->> 'title', ''), '\s+', ' ', 'g'));
  v_about text := nullif(btrim(coalesce(f ->> 'about', '')), '');
  v_bond text := nullif(f ->> 'bond', '');
  v_center uuid;
  v_rule text := coalesce(f ->> 'rule', '');
  v_criteria jsonb := coalesce(f -> 'criteria', '[]'::jsonb);
  v_people jsonb := coalesce(f -> 'interviewers', '[]'::jsonb);
  saved uuid;
  c jsonb;
  n int := 0;
begin
  if char_length(v_title) not between 2 and 120 or v_title ~ '[[:cntrl:]]' then
    raise exception 'title_invalid' using errcode = '22023';
  end if;
  if v_about is not null and char_length(v_about) > 2000 then
    raise exception 'about_invalid' using errcode = '22023';
  end if;
  if v_bond is not null and v_bond not in ('socio', 'associado', 'empregado', 'estagiario', 'prestador') then
    raise exception 'bond_invalid' using errcode = '22023';
  end if;
  if nullif(f ->> 'cost_center_id', '') is not null then
    if f ->> 'cost_center_id' !~ '^[0-9a-f-]{36}$' then
      raise exception 'cost_center_invalid' using errcode = '22023';
    end if;
    select cc.id into v_center from fin.cost_centers cc
    where cc.id = (f ->> 'cost_center_id')::uuid and cc.org_id = firm and cc.archived_at is null;
    if v_center is null then
      raise exception 'cost_center_invalid' using errcode = '22023';
    end if;
  end if;
  if v_rule !~ '^vaga-v[0-9]+$' then
    raise exception 'rule_invalid' using errcode = '22023';
  end if;
  if jsonb_typeof(v_criteria) <> 'array' or jsonb_array_length(v_criteria) > 12
     or exists (
       select 1 from jsonb_array_elements(v_criteria) x
       where jsonb_typeof(x) <> 'object'
          or char_length(btrim(regexp_replace(coalesce(x ->> 'text', ''), '\s+', ' ', 'g'))) not between 2 and 160
          or (x ->> 'text') ~ '[[:cntrl:]]'
          or coalesce(x ->> 'factor', '') !~ '^([a-z_]{2,40})?$') then
    raise exception 'criteria_invalid' using errcode = '22023';
  end if;
  if jsonb_typeof(v_people) <> 'array' or jsonb_array_length(v_people) > 30
     or exists (
       select 1 from jsonb_array_elements_text(v_people) u
       where u !~ '^[0-9a-f-]{36}$'
          or not exists (select 1 from core.memberships m where m.org_id = firm and m.user_id = u::uuid)) then
    raise exception 'interviewers_invalid' using errcode = '22023';
  end if;

  if p_vacancy is not null then
    select * into existing from work.vacancies v where v.id = p_vacancy and v.org_id = firm for update;
    if not found then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    if existing.status = 'closed' then
      raise exception 'vacancy_closed' using errcode = '22023';
    end if;
    update work.vacancies
    set title = v_title, bond = v_bond, cost_center_id = v_center, about = v_about, updated_at = now()
    where id = existing.id;
    saved := existing.id;
  else
    insert into work.vacancies (org_id, title, bond, cost_center_id, about, created_by)
    values (firm, v_title, v_bond, v_center, v_about, auth.uid())
    returning id into saved;
  end if;

  -- The criteria of a draft are written whole; an open vacancy keeps its own.
  if existing.id is null or existing.status = 'draft' then
    delete from work.vacancy_criteria x where x.vacancy_id = saved;
    for c in select value from jsonb_array_elements(v_criteria) loop
      n := n + 1;
      insert into work.vacancy_criteria (org_id, vacancy_id, position, text, factor, rule_version)
      values (firm, saved, n, btrim(regexp_replace(c ->> 'text', '\s+', ' ', 'g')), nullif(c ->> 'factor', ''), v_rule);
    end loop;
  end if;

  delete from work.vacancy_interviewers i
  where i.vacancy_id = saved and not (i.user_id::text in (select jsonb_array_elements_text(v_people)));
  insert into work.vacancy_interviewers (org_id, vacancy_id, user_id)
  select distinct firm, saved, u::uuid from jsonb_array_elements_text(v_people) u
  on conflict (vacancy_id, user_id) do nothing;

  perform private.record_audit(case when existing.id is null then 'work.vacancy_created' else 'work.vacancy_saved' end,
    firm, 'vacancy', saved::text,
    jsonb_build_object('criteria', (select count(*) from work.vacancy_criteria x where x.vacancy_id = saved),
      'interviewers', (select count(*) from work.vacancy_interviewers i where i.vacancy_id = saved),
      'rule', v_rule));
  perform private.vacancy_attention_sync(saved);
  return saved;
end
$$;
