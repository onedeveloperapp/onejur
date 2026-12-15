-- Who manages the team changes a person of it (parity TR-062): the bond, which says where the pay goes, the role's
-- title and the cost centre of the books; also the CPF, the day of admission and the name of who has no account (an
-- account's is the person's own). A member the Time has no row of yet gets one. On the trail with the keys changed,
-- never their values.
create or replace function api.team_person_save(p_person uuid, p_fields jsonb) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.team_guard();
  v work.team_people;
  v_keys text[];
begin
  if p_fields is null or jsonb_typeof(p_fields) <> 'object' then
    raise exception 'invalid' using errcode = '22023';
  end if;
  v_keys := array(select k from jsonb_object_keys(p_fields) k
                  where k in ('name', 'job_title', 'bond', 'cost_center_id', 'cpf', 'admitted_on') order by k);
  if cardinality(v_keys) = 0 then
    raise exception 'invalid' using errcode = '22023';
  end if;
  v := private.team_person_resolve(firm, p_person);
  if v.user_id is not null and p_fields ? 'name' then
    raise exception 'name_is_the_account' using errcode = '22023';
  end if;
  perform private.team_fields_check(firm, p_fields - 'file_id', v.id);
  update work.team_people set
    name = case when p_fields ? 'name' then btrim(regexp_replace(p_fields ->> 'name', '\s+', ' ', 'g')) else name end,
    job_title = case when p_fields ? 'job_title'
                     then nullif(btrim(regexp_replace(coalesce(p_fields ->> 'job_title', ''), '\s+', ' ', 'g')), '')
                     else job_title end,
    bond = case when p_fields ? 'bond' then nullif(p_fields ->> 'bond', '') else bond end,
    cost_center_id = case when p_fields ? 'cost_center_id' then nullif(p_fields ->> 'cost_center_id', '')::uuid
                          else cost_center_id end,
    cpf = case when p_fields ? 'cpf' then nullif(regexp_replace(coalesce(p_fields ->> 'cpf', ''), '[^0-9]', '', 'g'), '')
               else cpf end,
    admitted_on = case when p_fields ? 'admitted_on' then nullif(p_fields ->> 'admitted_on', '')::date
                       else admitted_on end,
    updated_at = now()
  where id = v.id;
  perform private.record_audit('work.team_person_saved', firm, 'team_person', v.id::text,
    jsonb_build_object('fields', to_jsonb(v_keys)));
  return v.id;
end
$$;
