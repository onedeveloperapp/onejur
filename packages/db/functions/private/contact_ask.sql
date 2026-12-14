-- Asks the client the e-mail and the mobile a court's screen asks of a claimant (parity TB-081): for each person of the
-- case's planned lawsuits going to a system whose screen asks them (who answers for a minor in their place) with one of
-- them missing, at most five, a question of its own in a new round of the account's questions, on the link and in the
-- conversation of whoever of the case wrote in the last 24 hours. Never while the client owes another answer (asked
-- once that round ends), never twice for a person with no answer, at most twice for a person whose answer did not say
-- it, nor past the account's ninth round. Returns how many it asked.
create or replace function private.contact_ask(p_case uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c cases.cases;
  v_round int;
  v_count int := 0;
  r record;
begin
  select * into c from cases.cases x where x.id = p_case;
  if not found or c.stage in ('closed', 'refused')
     or exists (select 1 from cases.answers a where a.case_id = p_case and a.answer is null) then
    return 0;
  end if;
  select coalesce(max(a.round), 0) + 1 into v_round from cases.answers a where a.case_id = p_case;
  if v_round > 9 then
    return 0;
  end if;
  for r in
    select distinct on (pe.id) pe.id, split_part(btrim(pe.full_name), ' ', 1) as first_name,
           pe.email is null as no_email, pe.phone is null as no_phone
    from lawsuits.lawsuits l
    join ref.screen_systems z on z.asks_contact and z.key = private.screen_key_of(private.filing_system_key(l.court,
      coalesce((select k.system from filing.packages k where k.lawsuit_id = l.id and k.status <> 'cancelled'), l.system)))
    join lawsuits.claimants cl on cl.lawsuit_id = l.id
    join cases.parties pa on pa.id = cl.party_id
    join core.people pe on pe.id = coalesce(
      (select g.person_id from cases.parties g where g.guardian_of = pa.id order by g.position limit 1), pa.person_id)
    where l.case_id = p_case and l.status = 'planned' and (pe.email is null or pe.phone is null)
      and (select count(*) from cases.answers a where a.case_id = p_case and a.person_id = pe.id) < 2
    order by pe.id
    limit 5
  loop
    v_count := v_count + 1;
    insert into cases.answers (org_id, case_id, round, code, question, person_id)
    values (c.org_id, p_case, v_round, 'contato_' || v_count,
            left('Para o tribunal aceitar a ação, precisamos ' || case
                   when r.no_email and r.no_phone then 'do e-mail e do celular'
                   when r.no_email then 'do e-mail'
                   else 'do celular com DDD' end
                 || ' de ' || coalesce(nullif(r.first_name, ''), 'quem entra na ação') || '.', 400),
            r.id);
  end loop;
  if v_count > 0 then
    perform private.record_work('cases.contact_asked', c.org_id, p_case, 'case', p_case::text);
    perform private.record_event('case', p_case::text, c.org_id, 'case.contact_asked',
      jsonb_build_object('questions', v_count));
    perform private.enqueue('msg.client_notice', p_case::text, c.org_id, '{}'::jsonb, now());
    perform private.enqueue('msg.question', v.id::text, c.org_id, '{}'::jsonb, now() + interval '5 seconds')
    from msg.conversations v
    where v.org_id = c.org_id and v.last_inbound_at > now() - interval '24 hours'
      and v.person_id in (select x.person_id from cases.parties x where x.case_id = p_case);
    perform private.enqueue('cases.state', p_case::text, c.org_id);
  end if;
  return v_count;
end
$$;
