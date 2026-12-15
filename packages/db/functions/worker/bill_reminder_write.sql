-- A step of a bill's reminders kept (fin.bill_reminder; FI-035 to FI-038), as the rule (cobranca-v1, in the worker)
-- decided it, checked here against what only the database knows, in one transaction:
--   none         no step now: the bill waits for the day of the next one (p_next_day), or for nothing more;
--   after        the end of the ladder, seven days after the due day: nothing more to the client; told to who decides
--                for the firm on the bell, once per bill, when something went to the client (kept as sent), else
--                ended in silence (skipped, nothing_sent); either way the bill becomes a person's to charge or inform;
--   before, due  to the client the bill is of, in the firm's name (the text p_body the worker wrote from the catalog),
--                through the firm's number of the official API only: skipped with why when it cannot go (no client, no
--                WhatsApp, SAIR or the notices stopped, no way to pay, no official number, a number of the Cloud API
--                with the client's 24 hours closed and no approved template, a test case out of the simulator); held
--                for the hours of the notices and the day's ceiling, shared with the process notices.
-- Each step once per bill (ops.outbound_notices, the occurrence the step); a message that went is OneJur's in the
-- client's conversation, through the outbox. The bill's next instant is written last. Returns what came of it.
create or replace function worker.bill_reminder_write(
  p_bill uuid,
  p_step text,
  p_body text,
  p_next_day date,
  p_rule text
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b fin.bills;
  s fin.firm_settings;
  v_next timestamptz := case when p_next_day is not null
    then (p_next_day + make_interval(hours => coalesce(((select private.knobs()) -> 'notices' ->> 'from_hour')::int, 8)))
         at time zone 'America/Sao_Paulo' end;
  v_client uuid;
  p core.people;
  v_wa text;
  n msg.numbers;
  v_test boolean;
  v_skip text;
  v_went boolean;
  v_at timestamptz;
  v_notice bigint;
  v_conversation uuid;
  v_message uuid;
  v_body text := btrim(coalesce(p_body, ''));
  v_user uuid;
begin
  select * into b from fin.bills x where x.id = p_bill for update;
  if not found then
    return 'none';
  end if;
  select * into s from fin.firm_settings x where x.org_id = b.org_id;
  -- A bill no longer reminded (paid, closed, set aside, the firm's reminders off) owes nothing more.
  if b.direction <> 'receive' or b.status <> 'open' or b.cents <= b.paid_cents or b.remind_off_at is not null
     or not coalesce(s.reminders_on and s.opened_on is not null, false) then
    update fin.bills set remind_next_at = null where id = b.id and remind_next_at is not null;
    return 'not_owed';
  end if;
  if p_step is null then
    update fin.bills set remind_next_at = v_next where id = b.id and remind_next_at is distinct from v_next;
    return 'none';
  end if;
  if p_step not in ('before', 'due', 'after') or coalesce(p_rule, '') !~ '^cobranca-v[0-9]+$' then
    raise exception 'step_invalid' using errcode = '22023';
  end if;
  if exists (select 1 from ops.outbound_notices r where r.kind = 'fin.bill_reminder' and r.subject_type = 'fin_bill'
             and r.subject_id = b.id::text and r.occurrence = p_step) then
    update fin.bills set remind_next_at = v_next where id = b.id and remind_next_at is distinct from v_next;
    return 'kept';
  end if;

  if p_step = 'after' then
    v_went := exists (select 1 from ops.outbound_notices r where r.kind = 'fin.bill_reminder'
                      and r.subject_type = 'fin_bill' and r.subject_id = b.id::text
                      and r.occurrence in ('before', 'due') and r.state in ('reserved', 'sending', 'sent', 'unconfirmed'));
    insert into ops.outbound_notices (org_id, kind, channel, subject_type, subject_id, recipient, occurrence, state,
                                      reason, sent_at, params)
    values (b.org_id, 'fin.bill_reminder', 'bell', 'fin_bill', b.id::text, 'firm', 'after',
            case when v_went then 'sent' else 'skipped' end, case when v_went then null else 'nothing_sent' end,
            case when v_went then now() end, jsonb_build_object('rule', p_rule));
    if v_went then
      -- Who decides for the firm: a sócio, or, in a firm with none, who manages the firm account.
      for v_user in
        select m.user_id from core.memberships m
        where m.org_id = b.org_id
          and (m.firm_function = 'socio'
               or (m.role in ('owner', 'admin') and not exists (
                     select 1 from core.memberships x where x.org_id = b.org_id and x.firm_function = 'socio')))
      loop
        perform private.notify(v_user, b.org_id, 'financeiro', 'financeiro.contas.bell_ended',
          'fin.bill_reminders_ended:' || b.id::text, '{}'::jsonb, '/financeiro/contas?ver=cobrar');
      end loop;
    end if;
    update fin.bills set remind_next_at = null where id = b.id;
    perform private.finance_bill_attention(b.id);
    perform private.record_audit('fin.bill_reminders_ended', b.org_id, 'fin_bill', b.id::text,
      jsonb_build_object('told', v_went, 'rule', p_rule));
    return case when v_went then 'told' else 'quiet' end;
  end if;

  v_client := (private.finance_bill_client(b.id)).person_id;
  select * into p from core.people x where x.id = v_client and x.org_id = b.org_id;
  v_wa := private.wa_of(p.phone);
  select * into n from msg.numbers x where x.org_id = b.org_id and x.state = 'active';
  v_test := coalesce((select k.is_test from cases.cases k where k.id = b.case_id), false);
  v_skip := case
    when p.id is null then 'no_client'
    when v_wa is null then 'no_phone'
    when exists (select 1 from msg.stops t where t.org_id = b.org_id and t.wa_id = v_wa) then 'stopped'
    when b.pay_link is null and s.pix_key is null and s.pay_link is null then 'no_way_to_pay'
    -- Only the official API sends a reminder: never a number of WhatsApp Web; the simulator stands where it stands.
    when n.id is null or n.provider not in ('meta', 'simulator') then 'no_official_number'
    when v_test and n.provider <> 'simulator' then 'test_case'
    -- Out of the client's 24 hours, the Cloud API sends only an approved template (the Meta app, FI-A07).
    when n.provider = 'meta' and not exists (
      select 1 from msg.conversations c where c.number_id = n.id and c.wa_id = v_wa
        and c.last_inbound_at > now() - interval '24 hours') then 'no_template'
    when char_length(v_body) not between 20 and 1024 then 'invalid_values'
  end;
  if v_skip is not null then
    insert into ops.outbound_notices (org_id, kind, channel, subject_type, subject_id, recipient, occurrence, state,
                                      reason, params)
    values (b.org_id, 'fin.bill_reminder', 'whatsapp', 'fin_bill', b.id::text, 'client', p_step, 'skipped', v_skip,
            jsonb_build_object('person', p.id, 'rule', p_rule))
    on conflict (kind, subject_type, subject_id, recipient, occurrence) do nothing;
    update fin.bills set remind_next_at = v_next where id = b.id and remind_next_at is distinct from v_next;
    return v_skip;
  end if;

  -- The hours of the notices in the client's place and the day's ceiling, the same lock the process notices take; a
  -- test case goes at once.
  perform pg_advisory_xact_lock(hashtext('notices:' || b.org_id::text));
  if not v_test then
    v_at := greatest(private.notice_slot(p.uf), private.finance_reminder_quota_at(b.org_id));
    if v_at > now() + interval '5 seconds' then
      update fin.bills set remind_next_at = v_at where id = b.id;
      return 'later';
    end if;
  end if;
  insert into ops.outbound_notices (org_id, kind, channel, subject_type, subject_id, recipient, occurrence, state,
                                    sending_at, params)
  values (b.org_id, 'fin.bill_reminder', 'whatsapp', 'fin_bill', b.id::text, 'client', p_step, 'sending', now(),
          jsonb_build_object('person', p.id, 'rule', p_rule))
  on conflict (kind, subject_type, subject_id, recipient, occurrence) do nothing
  returning id into v_notice;
  if v_notice is null then
    return 'kept';
  end if;
  if n.provider <> 'simulator'
     and not exists (select 1 from msg.conversations x where x.number_id = n.id and x.wa_id = v_wa) then
    perform private.usage_event('conversa.nova', b.org_id, null, n.provider);
  end if;
  insert into msg.conversations (org_id, number_id, wa_id, person_id)
  values (b.org_id, n.id, v_wa, p.id)
  on conflict (number_id, wa_id) do update
    set person_id = coalesce(msg.conversations.person_id, excluded.person_id), updated_at = now()
  returning id into v_conversation;
  insert into msg.messages (org_id, conversation_id, number_id, direction, kind, body, state, author, notice_id)
  values (b.org_id, v_conversation, n.id, 'out', 'text', v_body, 'queued', 'onejur', v_notice)
  returning id into v_message;
  -- The conversation moves, its preview kept: the value of a reminder is only for who reads the books (FI-039).
  update msg.conversations set last_message_at = now(), updated_at = now() where id = v_conversation;
  perform private.enqueue('msg.send', v_message::text, b.org_id, '{}'::jsonb, now());
  update fin.bills set remind_next_at = v_next where id = b.id and remind_next_at is distinct from v_next;
  perform private.record_audit('fin.bill_reminder_sent', b.org_id, 'fin_bill', b.id::text,
    jsonb_build_object('step', p_step, 'rule', p_rule));
  return 'sent';
end
$$;
