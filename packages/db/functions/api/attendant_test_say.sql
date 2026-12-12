-- Who manages the firm or a sócio writes on the attendant's test phone (parity AT-038): a new test conversation, as a
-- new contact or as the client of an open case they choose, or the next message of their own one; the attendant's
-- answer is asked of the job msg.attendant_test on the interactive lane, and the phone reads the row until it comes.
-- Only one answer waits at a time; at most attendant_tests_per_hour answers an hour per firm. Nothing else is written:
-- no case, no message, no approval. A person keeps their five newest test conversations. On the record with neither
-- what was written nor the answer. Returns the test conversation.
create or replace function api.attendant_test_say(p_test uuid, p_text text, p_case uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_text text := btrim(coalesce(p_text, ''));
  v_per_hour int := coalesce(((select private.knobs()) ->> 'attendant_tests_per_hour')::int, 120);
  t msg.attendant_tests;
begin
  if not private.attendant_manager() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if char_length(v_text) not between 1 and 1000 then
    raise exception 'test_text' using errcode = '22023';
  end if;
  if (select count(*) from ai.runs r where r.org_id = v_firm and r.subject_type = 'attendant_test'
        and r.started_at > now() - interval '1 hour')
     + (select count(*) from msg.attendant_tests x where x.org_id = v_firm and x.status = 'waiting') >= v_per_hour then
    raise exception 'test_limit' using errcode = '54000';
  end if;
  if p_test is null then
    if p_case is not null and not exists (select 1 from cases.cases k where k.id = p_case and k.org_id = v_firm
                                            and k.stage not in ('closed', 'refused')) then
      raise exception 'case_not_found' using errcode = 'P0002';
    end if;
    insert into msg.attendant_tests (org_id, user_id, case_id, messages)
    values (v_firm, auth.uid(), p_case, jsonb_build_array(jsonb_build_object('de', 'pessoa', 'texto', v_text)))
    returning * into t;
    delete from msg.attendant_tests x
    where x.user_id = auth.uid() and x.id not in (select y.id from msg.attendant_tests y where y.user_id = auth.uid()
                                                   order by y.created_at desc limit 5);
  else
    select * into t from msg.attendant_tests x where x.id = p_test and x.user_id = auth.uid() and x.org_id = v_firm
    for update;
    if not found then
      raise exception 'test_not_found' using errcode = 'P0002';
    end if;
    if t.status = 'waiting' then
      raise exception 'test_waiting' using errcode = '55000';
    end if;
    if jsonb_array_length(t.messages) >= 58 then
      raise exception 'test_long' using errcode = '22023';
    end if;
    update msg.attendant_tests
    set messages = messages || jsonb_build_array(jsonb_build_object('de', 'pessoa', 'texto', v_text)),
        status = 'waiting', code = null, outcome = null, asked_at = now(), finished_at = null
    where id = t.id
    returning * into t;
  end if;
  perform private.enqueue('msg.attendant_test', t.id::text, v_firm, '{}'::jsonb, now());
  perform private.record_audit('msg.attendant_test_asked', v_firm, 'attendant_test', t.id::text,
    jsonb_build_object('as', case when t.case_id is null then 'new' else 'client' end));
  return t.id;
end
$$;
