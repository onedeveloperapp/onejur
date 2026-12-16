-- A person of the firm opens a case by hand, the exception (parity CA-001, CA-002, CA-008): of one of the firm's areas
-- (its own, or the area of a module the firm has), for a person given by their documents or typed (a CPF the firm
-- already has opens it for that person, and what came only fills what they lack). The case takes the firm's next
-- number, the module's latest published version (by its trigger) or the area's script in force, the test mark of a
-- test firm, and whoever opened it answers for it. On the case's timeline and on the record with its number, never a
-- person's data; its state is computed by the worker at once (cases.state), and the Funil follows the person's
-- conversations (F12). Never in a support visit. Returns the case's id and number.
drop function if exists api.open_case(uuid, jsonb, jsonb, text);
create or replace function api.open_case(p_area uuid, p_person jsonb, p_read jsonb, p_note text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_module text;
  v_script uuid;
  v_person uuid;
  v_number int;
  v_case uuid;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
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
  select l.module_key into v_module
  from core.firm_areas a left join ref.law_areas l on l.key = a.law_area
  where a.id = p_area and a.org_id = v_firm and a.removed_at is null;
  if not found then
    raise exception 'area_not_found' using errcode = 'P0002';
  end if;
  if v_module is not null and not exists (
    select 1 from core.firm_modules m where m.org_id = v_firm and m.module_key = v_module) then
    raise exception 'module_not_given' using errcode = '42501';
  end if;
  if v_note is not null and char_length(v_note) > 2000 then
    raise exception 'note_too_long' using errcode = '22023';
  end if;
  if v_module is null then
    select s.id into v_script from core.area_scripts s
    where s.area_id = p_area and s.status = 'published' order by s.version desc limit 1;
  end if;

  v_person := private.person_take(v_firm, p_person, p_read);
  -- The firm's row holds the numbering: two cases opened at once take two numbers.
  perform 1 from core.firms f where f.id = v_firm for update;
  select coalesce(max(c.number), 0) + 1 into v_number from cases.cases c where c.org_id = v_firm;
  insert into cases.cases (org_id, number, area_id, module_key, area_script_id, origin, stage, responsible_id, note,
                           is_test, opened_by)
  values (v_firm, v_number, p_area, v_module, v_script, 'hand', 'documents', auth.uid(), v_note,
          exists (select 1 from core.firm_entitlements e where e.org_id = v_firm and e.test_since is not null),
          auth.uid())
  returning id into v_case;
  insert into cases.parties (case_id, org_id, person_id, role, added_by)
  values (v_case, v_firm, v_person, 'author', auth.uid());
  -- Who a case is for is the firm's client from now on (parity CA-092).
  update core.people set funnel_stage = 'client', funnel_since = now(), updated_at = now()
    where id = v_person and funnel_stage <> 'client';
  perform private.case_needs_write(v_case);

  perform private.record_event('case', v_case::text, v_firm, 'case.opened', jsonb_build_object('origin', 'hand'));
  perform private.record_audit('cases.case_opened', v_firm, 'case', v_case::text,
    jsonb_build_object('number', v_number, 'origin', 'hand'));
  perform private.enqueue('cases.state', v_case::text, v_firm);
  -- The firm's POP of a case opened and the firm's work of the area's script, by OneJur (F11, TR-035, TR-036).
  perform private.enqueue('work.pop_on_case_open', v_case::text, v_firm);
  -- The Funil follows the person's conversations, where the card of the area ends with this case (F12, MK-003).
  perform private.funnel_due(x.id) from msg.conversations x where x.org_id = v_firm and x.person_id = v_person;
  return jsonb_build_object('case', v_case, 'number', v_number);
end
$$;
