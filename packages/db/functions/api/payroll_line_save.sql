-- Who enters in the books changes a line of an open month (parity TR-065): a value typed (it is no longer marked as
-- read), the person of the Time it is of, that it is not of the firm (set aside, or back), or a name of the report the
-- Time does not have included in it with no account (an employee unless said an intern: the payroll's bonds). A line
-- of a closed month does not change. On the trail with the keys changed, never their values. Answers the person of the
-- Time the line is of.
create or replace function api.payroll_line_save(p_line uuid, p_fields jsonb) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate', false);
  l work.payroll_lines;
  m work.payroll_months;
  v_field text;
  v_touched text[] := '{}';
  v_person uuid;
  v_aside boolean;
begin
  if p_fields is null or jsonb_typeof(p_fields) <> 'object' then
    raise exception 'invalid' using errcode = '22023';
  end if;
  select * into l from work.payroll_lines x where x.id = p_line and x.org_id = firm for update;
  if l.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into m from work.payroll_months x where x.id = l.month_id for update;
  if m.status = 'closed' then
    raise exception 'month_closed' using errcode = '22023';
  end if;
  foreach v_field in array array['gross', 'charges', 'benefits', 'net'] loop
    if p_fields ? (v_field || '_cents') then
      if jsonb_typeof(p_fields -> (v_field || '_cents')) <> 'number'
         or (p_fields ->> (v_field || '_cents'))::numeric not between 0 and 100000000
         or (p_fields ->> (v_field || '_cents'))::numeric <> trunc((p_fields ->> (v_field || '_cents'))::numeric) then
        raise exception 'cents' using errcode = '22023';
      end if;
      v_touched := v_touched || v_field;
    end if;
  end loop;
  v_person := l.team_person_id;
  if p_fields ? 'team_person_id' then
    if p_fields ->> 'team_person_id' is null then
      v_person := null;
    else
      select t.id into v_person from work.team_people t
      where t.id::text = p_fields ->> 'team_person_id' and t.org_id = firm;
      if v_person is null then
        raise exception 'team_person_id' using errcode = '22023';
      end if;
    end if;
  end if;
  if nullif(p_fields ->> 'include', '') is not null then
    if p_fields ->> 'include' not in ('empregado', 'estagiario') then
      raise exception 'bond' using errcode = '22023';
    end if;
    insert into work.team_people (org_id, name, cpf, bond, admitted_on, created_by)
    values (firm, l.report_name, l.report_cpf, p_fields ->> 'include', m.month, auth.uid())
    returning id into v_person;
    perform private.record_audit('work.team_admitted', firm, 'team_person', v_person::text,
      jsonb_build_object('bond', p_fields ->> 'include', 'uses_onejur', false, 'from', 'payroll'));
  end if;
  v_aside := case when p_fields ? 'set_aside' then coalesce((p_fields ->> 'set_aside')::boolean, false)
                  when v_person is not null and v_person is distinct from l.team_person_id then false
                  else l.set_aside_at is not null end;
  update work.payroll_lines set
    gross_cents = case when 'gross' = any (v_touched) then (p_fields ->> 'gross_cents')::bigint else gross_cents end,
    charges_cents = case when 'charges' = any (v_touched) then (p_fields ->> 'charges_cents')::bigint else charges_cents end,
    benefits_cents = case when 'benefits' = any (v_touched) then (p_fields ->> 'benefits_cents')::bigint else benefits_cents end,
    net_cents = case when 'net' = any (v_touched) then (p_fields ->> 'net_cents')::bigint else net_cents end,
    read_fields = array(select f from unnest(read_fields) f where not f = any (v_touched)),
    team_person_id = v_person,
    set_aside_at = case when v_aside then coalesce(set_aside_at, now()) end,
    set_aside_by = case when v_aside then coalesce(set_aside_by, auth.uid()) end,
    updated_at = now()
  where id = l.id;
  perform private.record_audit('work.payroll_line_saved', firm, 'payroll_line', l.id::text,
    jsonb_build_object('fields', (select jsonb_agg(k order by k) from jsonb_object_keys(p_fields) k)));
  return v_person;
end
$$;
