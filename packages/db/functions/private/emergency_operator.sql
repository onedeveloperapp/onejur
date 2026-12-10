-- The operator's emergency script (parity OP-054; D4, accepted on 2026-12-10): what only SQL run as postgres does,
-- because the console's own door, the operator's second factor at aal2, is what was lost. No grant to any role: only
-- the owner runs these (docs/operacao/emergencia-do-operador.md says when and how). Each leaves its line on the trail,
-- by the system, with the reason and who ran it; neither is a way around the console for anyone else.

-- An operator locked out of their second factor: their factors and sessions removed, so the next sign-in with the
-- password asks a new factor before the console opens. Only an operator's: anyone else's factor is the operator's act
-- in the console (admin.reset_factors), with the operator's own factor and a reason.
create or replace function private.emergency_operator_factors(p_email text, p_reason text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  reason text := btrim(coalesce(p_reason, ''));
  person uuid;
  factors int;
  sessions int;
begin
  if char_length(reason) not between 8 and 500 then
    raise exception 'reason_invalid' using errcode = '22023';
  end if;
  select u.id into person from auth.users u where lower(u.email) = lower(btrim(coalesce(p_email, '')));
  if person is null then
    raise exception 'person_not_found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from ops.operators o where o.user_id = person and o.removed_at is null) then
    raise exception 'not_an_operator' using errcode = '42501',
      hint = 'Only an operator''s factor goes by this path; anyone else''s is zeroed in the console.';
  end if;
  with gone as (delete from auth.mfa_factors f where f.user_id = person returning 1)
  select count(*) into factors from gone;
  with gone as (delete from auth.sessions s where s.user_id = person returning 1)
  select count(*) into sessions from gone;
  perform private.record_audit('ops.emergency_factors_reset', null, 'person', person::text,
    jsonb_build_object('reason', reason, 'removed', factors, 'sessions', sessions, 'run_by', session_user));
  return jsonb_build_object('removed', factors, 'sessions', sessions);
end
$$;

-- The first operator, and the way back if none is left: the role given by SQL, only while no operator operates (with
-- one, the role is given in the console, /admin/contas), never to a person of a firm.
create or replace function private.emergency_first_operator(p_email text, p_note text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  note text := btrim(coalesce(p_note, ''));
  person uuid;
begin
  if char_length(note) not between 8 and 500 then
    raise exception 'note_invalid' using errcode = '22023';
  end if;
  if exists (select 1 from ops.operators o where o.removed_at is null) then
    raise exception 'operators_exist' using errcode = '42501',
      hint = 'An operator gives the role in the console, /admin/contas.';
  end if;
  select u.id into person from auth.users u where lower(u.email) = lower(btrim(coalesce(p_email, '')));
  if person is null or not exists (select 1 from core.profiles p where p.id = person) then
    raise exception 'person_not_found' using errcode = 'P0002';
  end if;
  if exists (select 1 from core.memberships m where m.user_id = person) then
    raise exception 'operator_in_firm' using errcode = '42501';
  end if;
  insert into ops.operators (user_id, added_by, added_at, note)
  values (person, null, now(), note)
  on conflict (user_id) do update
  set added_by = null, added_at = now(), note = excluded.note, removed_at = null, removed_by = null;
  perform private.record_audit('ops.emergency_operator_given', null, 'person', person::text,
    jsonb_build_object('note', note, 'run_by', session_user));
  return 'given';
end
$$;
