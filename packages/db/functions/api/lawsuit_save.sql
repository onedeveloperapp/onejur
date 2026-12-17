-- A person of the firm edits a case's planned lawsuit ("Editar processo"; parity TB-016), at aal2 and never in a
-- support visit: its state court, comarca and unit, its kind, its forum (the domicile, or another with the reason; the
-- rule @onejur/rules/processo checked it in the command), the opposing parties (each with its name and CPF or CNPJ, the
-- first in opponent_name and the others, at most nine, in other_opponents; with more than one, each needs its name),
-- the subject, each claimant's value and free justice, and the firm's lawyers who sign it. Saving confirms the plan:
-- the line to check it closes. A sócio, an advogado or the controladoria. Only a planned lawsuit is edited here; a
-- filed one is F6's.
create or replace function api.lawsuit_save(p_id uuid, p_fields jsonb) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  l lawsuits.lawsuits;
  f jsonb := coalesce(p_fields, '{}'::jsonb);
  v_opponents jsonb;
  x jsonb;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if private.firm_function() is null or private.firm_function() not in ('socio', 'advogado', 'controladoria') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into l from lawsuits.lawsuits z where z.id = p_id and z.org_id = firm for update;
  if not found then
    raise exception 'lawsuit_not_found' using errcode = 'P0002';
  end if;
  if l.status <> 'planned' then
    raise exception 'lawsuit_not_planned' using errcode = '22023';
  end if;
  if f ->> 'court' is not null and not exists (select 1 from ref.courts r where r.acronym = f ->> 'court') then
    raise exception 'lawsuit_court' using errcode = '22023';
  end if;
  if f ->> 'kind' is not null and f ->> 'kind' not in ('juizado', 'comum') then
    raise exception 'lawsuit_kind' using errcode = '22023';
  end if;
  -- The opposing parties as the form sent them (a list), or the one of an older form; those left blank go.
  select coalesce(jsonb_agg(o order by n), '[]'::jsonb) into v_opponents
  from (select n, jsonb_build_object(
                 'name', nullif(btrim(regexp_replace(coalesce(e ->> 'name', ''), '\s+', ' ', 'g')), ''),
                 'doc', nullif(regexp_replace(coalesce(e ->> 'doc', ''), '\D', '', 'g'), '')) o
        from jsonb_array_elements(case when jsonb_typeof(f -> 'opponents') = 'array' then f -> 'opponents'
                                       else jsonb_build_array(jsonb_build_object('name', f ->> 'opponent_name',
                                                                                 'doc', f ->> 'opponent_doc')) end)
             with ordinality as y (e, n)) z
  where o ->> 'name' is not null or o ->> 'doc' is not null;
  if jsonb_array_length(v_opponents) > 10 then
    raise exception 'lawsuit_opponents' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(v_opponents) o
             where o ->> 'doc' is not null and o ->> 'doc' !~ '^([0-9]{11}|[0-9]{14})$') then
    raise exception 'lawsuit_opponent_doc' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(v_opponents) o
             where char_length(coalesce(o ->> 'name', '')) > 200
                or (jsonb_array_length(v_opponents) > 1 and o ->> 'name' is null)) then
    raise exception 'lawsuit_opponent_name' using errcode = '22023';
  end if;
  update lawsuits.lawsuits
  set court = coalesce(nullif(f ->> 'court', ''), court),
      comarca = nullif(btrim(coalesce(f ->> 'comarca', '')), ''),
      unit = nullif(btrim(coalesce(f ->> 'unit', '')), ''),
      unit_by = case when nullif(btrim(coalesce(f ->> 'unit', '')), '') is distinct from unit then 'person'
                     else unit_by end,
      kind = coalesce(nullif(f ->> 'kind', ''), kind),
      forum_basis = coalesce(nullif(f ->> 'forum_basis', ''), forum_basis),
      forum_city = coalesce(nullif(btrim(coalesce(f ->> 'forum_city', '')), ''), forum_city),
      forum_uf = coalesce(nullif(upper(btrim(coalesce(f ->> 'forum_uf', ''))), ''), forum_uf),
      forum_reason = nullif(btrim(coalesce(f ->> 'forum_reason', '')), ''),
      opponent_name = v_opponents -> 0 ->> 'name',
      opponent_doc = v_opponents -> 0 ->> 'doc',
      other_opponents = case when jsonb_array_length(v_opponents) > 1 then v_opponents - 0 else '[]'::jsonb end,
      subject = nullif(btrim(coalesce(f ->> 'subject', '')), ''),
      confirmed_at = now(), confirmed_by = auth.uid(), updated_at = now()
  where id = l.id;
  for x in select * from jsonb_array_elements(coalesce(f -> 'claimants', '[]'::jsonb)) loop
    update lawsuits.claimants
    set claim_cents = nullif((x ->> 'claim_cents')::bigint, 0),
        free_justice = coalesce((x ->> 'free_justice')::boolean, free_justice)
    where lawsuit_id = l.id and party_id = (x ->> 'party_id')::uuid;
  end loop;
  if jsonb_typeof(f -> 'lawyers') = 'array' then
    delete from lawsuits.lawyers where lawsuit_id = l.id;
    insert into lawsuits.lawyers (lawsuit_id, org_id, user_id, position)
    select l.id, firm, (u.v #>> '{}')::uuid, (u.n - 1)::smallint
    from jsonb_array_elements(f -> 'lawyers') with ordinality as u (v, n)
    where exists (select 1 from core.memberships me join core.bar_registrations b on b.user_id = me.user_id
                  where me.org_id = firm and me.user_id = (u.v #>> '{}')::uuid);
  end if;
  perform private.attention_close('lawsuits.plan_check', firm, 'lawsuit', l.id::text);
  perform private.lawsuit_derive(l.id);
  perform private.record_audit('lawsuits.saved', firm, 'lawsuit', l.id::text, '{}'::jsonb);
  perform private.record_event('case', l.case_id::text, firm, 'case.lawsuit_saved', '{}'::jsonb);
  perform private.enqueue('cases.state', l.case_id::text, firm);
  -- A plan confirmed may let OneJur start the petition (private.piece_due).
  perform private.enqueue('cases.advance', l.case_id::text, firm);
  return l.id;
exception when check_violation then
  raise exception 'lawsuit_invalid' using errcode = '22023';
end
$$;
