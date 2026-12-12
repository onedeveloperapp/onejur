-- How the case goes on after a meeting held (parity AT-032): a sócio or an advogado of the firm says it once the meeting
-- began. seguir ends the case's pause and OneJur tells the client the case goes on; remarcar and faltou (the client did
-- not come) close it and OneJur offers the client new free times of a lawyer, the pause carried to the new ask, or a
-- person agrees on the time when nobody has one. Returns the new ask's id, or null.
create or replace function api.meeting_decide(p_meeting uuid, p_outcome text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  m work.client_meetings;
  v_offer jsonb;
  v_new uuid;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if private.firm_function() not in ('socio', 'advogado') and private.firm_role() not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_outcome is null or p_outcome not in ('seguir', 'remarcar', 'faltou') then
    raise exception 'outcome_invalid' using errcode = '22023';
  end if;
  select * into m from work.client_meetings x where x.id = p_meeting and x.org_id = firm for update;
  if not found then
    raise exception 'meeting_not_found' using errcode = 'P0002';
  end if;
  if m.status <> 'scheduled' or m.starts_at > now() then
    raise exception 'meeting_not_held' using errcode = '22023';
  end if;
  update work.client_meetings
  set status = 'done', outcome = p_outcome, decided_by = auth.uid(), decided_at = now(), updated_at = now()
  where id = m.id;
  if p_outcome = 'seguir' then
    update cases.case_pauses set ended_at = now(), ended_by = auth.uid(), end_kind = 'seguir'
    where meeting_id = m.id and ended_at is null;
    perform private.enqueue('msg.meeting_word', m.id::text, firm, '{}'::jsonb, now());
  else
    v_offer := case when m.case_id is not null then private.meeting_offer(firm, m.case_id) end;
    insert into work.client_meetings (org_id, conversation_id, case_id, lawyer_id, status, blocks, subject, offered,
                                      offered_at)
    values (firm, m.conversation_id, m.case_id, (v_offer ->> 'lawyer_id')::uuid,
            case when v_offer is null then 'to_person' else 'offered' end, m.blocks, m.subject,
            coalesce(v_offer -> 'times', '[]'::jsonb), now())
    returning id into v_new;
    update cases.case_pauses set meeting_id = v_new where meeting_id = m.id and ended_at is null;
    perform private.enqueue('msg.meeting_word', v_new::text, firm, jsonb_build_object('why', p_outcome), now());
  end if;
  if m.case_id is not null then
    perform private.record_event('case', m.case_id::text, firm, 'case.meeting_decided',
      jsonb_build_object('meeting', m.id, 'outcome', p_outcome));
  end if;
  perform private.record_audit('work.meeting_decided', firm, 'meeting', m.id::text, jsonb_build_object('outcome', p_outcome));
  perform private.attention_close('work.meeting_undecided', firm, 'meeting', m.id::text);
  return v_new;
end
$$;
