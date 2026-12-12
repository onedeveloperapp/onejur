-- A person of the firm registers someone, with no case (parity CA-095; the product rule that a registration starts from
-- documents): given by their identity and proof of address, each field read marked, or typed. A CPF the firm already
-- has answers as that person, what came filling only what they lack; anyone else comes in as a contact. On the record
-- with whether the person was new, never their data. Never in a support visit. Returns the person and whether the firm
-- already had them.
drop function if exists api.save_person(jsonb, jsonb);
create or replace function api.save_person(p_person jsonb, p_read jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_cpf text := nullif(regexp_replace(coalesce(p_person ->> 'cpf', ''), '[^0-9]', '', 'g'), '');
  v_known boolean := false;
  v_person uuid;
begin
  if auth.uid() is null or v_firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  if v_cpf is not null then
    v_known := exists (select 1 from core.people p where p.org_id = v_firm and p.cpf = v_cpf);
  end if;
  v_person := private.person_take(v_firm, coalesce(p_person, '{}'::jsonb) - 'id', p_read);
  perform private.record_audit('core.person_saved', v_firm, 'person', v_person::text,
    jsonb_build_object('known', v_known));
  return jsonb_build_object('person', v_person, 'known', v_known);
end
$$;
