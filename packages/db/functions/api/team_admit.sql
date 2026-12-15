-- Who manages the team admits a person (parity TR-061), from the document OneJur read or typed: the row of the Time
-- (the name, the CPF, the role's title, the bond, the cost centre, the day of admission and the document, kept with the
-- person and opened only by who manages the team), and, when the person will use OneJur, the invitation to their
-- address with the function that decides what they see (api.invite, in this transaction: an invitation refused, by the
-- seats or an address already in the firm, admits nobody), and the firm's POPs of admission put in motion from the day
-- of admission (private.pop_apply_on). Never a salary. On the trail; the reading of the document counted as OneJur's
-- work when the admission came from it. Answers the person, the invitation and its link's token (this once), and how
-- many POPs started.
create or replace function api.team_admit(p_fields jsonb)
returns table (person_id uuid, invitation_id uuid, token text, pops integer)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.team_guard();
  v_name text := nullif(btrim(regexp_replace(coalesce(p_fields ->> 'name', ''), '\s+', ' ', 'g')), '');
  v_email text := nullif(lower(btrim(coalesce(p_fields ->> 'email', ''))), '');
  v_uses boolean := coalesce((p_fields ->> 'uses_onejur')::boolean, false);
  v_function text := nullif(p_fields ->> 'firm_function', '');
  v_admitted date;
  v_person uuid;
  v_invitation uuid;
  v_token text;
  v_pops int := 0;
  v_file uuid := nullif(p_fields ->> 'file_id', '')::uuid;
begin
  perform private.team_fields_check(firm, p_fields, null);
  if v_name is null then
    raise exception 'name' using errcode = '22023';
  end if;
  if nullif(p_fields ->> 'bond', '') is null then
    raise exception 'bond' using errcode = '22023';
  end if;
  if v_email is not null and (v_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' or char_length(v_email) > 254) then
    raise exception 'email' using errcode = '22023';
  end if;
  if v_uses and v_email is null then
    raise exception 'email' using errcode = '22023';
  end if;
  if v_uses and (v_function is null or v_function not in ('socio', 'advogado', 'controladoria', 'atendimento')) then
    raise exception 'firm_function' using errcode = '22023';
  end if;
  v_admitted := coalesce(nullif(p_fields ->> 'admitted_on', '')::date, private.brasilia_today());
  perform private.team_lock(firm);
  if v_email is not null and exists (
    select 1 from work.team_people t where t.org_id = firm and t.email = v_email and t.left_on is null
  ) then
    raise exception 'already_in_team' using errcode = '23505';
  end if;
  if v_uses then
    select i.invitation_id, i.token into v_invitation, v_token
    from api.invite(v_email, 'member', v_function::core.firm_function) i;
  end if;
  insert into work.team_people (org_id, name, email, cpf, job_title, bond, cost_center_id, admitted_on, file_id,
                                created_by)
  values (firm, v_name, v_email,
          nullif(regexp_replace(coalesce(p_fields ->> 'cpf', ''), '[^0-9]', '', 'g'), ''),
          nullif(btrim(regexp_replace(coalesce(p_fields ->> 'job_title', ''), '\s+', ' ', 'g')), ''),
          p_fields ->> 'bond', nullif(p_fields ->> 'cost_center_id', '')::uuid, v_admitted, v_file, auth.uid())
  returning id into v_person;
  v_pops := coalesce(private.pop_apply_on(firm, 'admission', 'team_person', v_person::text, v_admitted, null,
                                          v_person), 0);
  perform private.record_audit('work.team_admitted', firm, 'team_person', v_person::text,
    jsonb_build_object('bond', p_fields ->> 'bond', 'uses_onejur', v_uses, 'invitation', v_invitation, 'pops', v_pops,
                       'from', case when v_file is null then 'typed' else 'document' end));
  if v_file is not null and exists (
    select 1 from ai.document_reads r
    where r.file_id = v_file and r.org_id = firm and r.reading = 'admission' and r.status = 'done'
  ) then
    perform private.record_work('work.team_admission_read', firm, null, 'team_person', v_person::text, true);
  end if;
  return query select v_person, v_invitation, v_token, v_pops;
end
$$;
