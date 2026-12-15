-- What the fields of a person of the team may hold (parity TR-061, TR-062), checked as the columns' own checks say,
-- with the field's code when one cannot stand: the name (2 to 120), the role's title (2 to 80), the bond, the cost
-- centre (of the firm, not archived), the CPF (its check digits), the day of admission (from 1950 to a year from today)
-- and the document (a kept file of the team's purpose that no other person keeps). Only the keys given are checked.
create or replace function private.team_fields_check(p_org uuid, p_fields jsonb, p_person uuid) returns void
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_name text := nullif(btrim(regexp_replace(coalesce(p_fields ->> 'name', ''), '\s+', ' ', 'g')), '');
  v_job text := nullif(btrim(regexp_replace(coalesce(p_fields ->> 'job_title', ''), '\s+', ' ', 'g')), '');
  v_cpf text := nullif(regexp_replace(coalesce(p_fields ->> 'cpf', ''), '[^0-9]', '', 'g'), '');
  v_day text := nullif(p_fields ->> 'admitted_on', '');
begin
  if p_fields is null or jsonb_typeof(p_fields) <> 'object' then
    raise exception 'invalid' using errcode = '22023';
  end if;
  if p_fields ? 'name' and (v_name is null or char_length(v_name) not between 2 and 120 or v_name ~ '[[:cntrl:]]') then
    raise exception 'name' using errcode = '22023';
  end if;
  if p_fields ? 'job_title' and v_job is not null and (char_length(v_job) not between 2 and 80 or v_job ~ '[[:cntrl:]]') then
    raise exception 'job_title' using errcode = '22023';
  end if;
  if p_fields ? 'bond' and p_fields ->> 'bond' is not null
     and p_fields ->> 'bond' not in ('socio', 'associado', 'empregado', 'estagiario', 'prestador') then
    raise exception 'bond' using errcode = '22023';
  end if;
  if p_fields ? 'cpf' and v_cpf is not null and not private.cpf_ok(v_cpf) then
    raise exception 'cpf' using errcode = '22023';
  end if;
  if p_fields ? 'cost_center_id' and p_fields ->> 'cost_center_id' is not null and not exists (
    select 1 from fin.cost_centers c
    where c.id::text = p_fields ->> 'cost_center_id' and c.org_id = p_org and c.archived_at is null
  ) then
    raise exception 'cost_center_id' using errcode = '22023';
  end if;
  if p_fields ? 'admitted_on' and v_day is not null
     and (v_day !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or v_day::date < date '1950-01-01'
          or v_day::date > private.brasilia_today() + 365) then
    raise exception 'admitted_on' using errcode = '22023';
  end if;
  if p_fields ? 'file_id' and p_fields ->> 'file_id' is not null and not exists (
    select 1 from docs.files f
    where f.id::text = p_fields ->> 'file_id' and f.org_id = p_org and f.purpose = 'team' and f.state = 'stored'
      and f.deleted_at is null
      and not exists (select 1 from work.team_people t where t.file_id = f.id and t.id is distinct from p_person)
  ) then
    raise exception 'file_id' using errcode = '22023';
  end if;
end
$$;
