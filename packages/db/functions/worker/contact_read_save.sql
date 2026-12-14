-- What the rule read of a client's answer about their contact (parity TB-081; contato-v1): the e-mail and the mobile go
-- into the person's record only where it had nothing (what the record holds changes on the person's own page), as
-- OneJur's work; the packages of the case are checked again, and what is still missing is asked once more.
create or replace function worker.contact_read_save(p_answer uuid, p_email text, p_phone text, p_rule text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a cases.answers;
  pe core.people;
  v_email text := case when p_email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' and char_length(p_email) <= 160 then lower(p_email) end;
  v_phone text := case when p_phone ~ '^55[1-9][0-9]9[0-9]{8}$' then p_phone end;
  v_took boolean;
begin
  select * into a from cases.answers x
  where x.id = p_answer and x.person_id is not null and x.answer is not null and x.read_at is null for update;
  if not found then
    return 'not_due';
  end if;
  update cases.answers set read_at = now() where id = a.id;
  select * into pe from core.people x where x.id = a.person_id for update;
  v_took := (pe.email is null and v_email is not null) or (pe.phone is null and v_phone is not null);
  if v_took then
    update core.people
    set email = coalesce(email, v_email), phone = coalesce(phone, v_phone), updated_at = now()
    where id = pe.id;
    perform private.record_work('cases.contact_read', a.org_id, a.case_id, 'person', pe.id::text);
  end if;
  perform private.record_event('case', a.case_id::text, a.org_id, 'case.contact_read',
    jsonb_build_object('rule', left(coalesce(p_rule, ''), 30), 'email', v_email is not null,
                       'phone', v_phone is not null));
  perform private.enqueue('filing.package_check', k.id::text, a.org_id)
  from filing.packages k join lawsuits.lawsuits l on l.id = k.lawsuit_id
  where l.case_id = a.case_id and l.status = 'planned' and k.status = 'built';
  perform private.contact_ask(a.case_id);
  return case when v_took then 'read' else 'nothing' end;
end
$$;
