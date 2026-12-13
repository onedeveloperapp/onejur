-- The ad a conversation came from (docs/PLANO.md F4; parity AT-016), with two firms: the referral of a "click to
-- WhatsApp" ad is kept on the conversation, with nothing of the person; the list and the contact's card say so; a case
-- OneJur opens from it has the origin ads; a conversation of no ad keeps the origin conversation; a firm testing counts
-- no wait; nothing crosses firms.
select plan(11);

select tests.two_firms();
insert into core.firm_areas (org_id, law_area, name, source) values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select tests.sign_out();

select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'contactName', 'Maria Teste',
  'providerMessageId', 'wamid.1', 'kind', 'text', 'body', 'Vi o anúncio de vocês.',
  'adReferral', jsonb_build_object('sourceType', 'ad', 'sourceId', '120000000000000', 'sourceUrl', 'https://fb.me/exemplo',
                                   'headline', 'Cobrança indevida no cartão', 'ctwaClid', 'ARAkLm-exemplo'))));
select tests.keep('conv', (select id from msg.conversations where wa_id = '5562999990001'));

select is((select ad_referral from msg.conversations where id = tests.id('conv')),
  '{"source_type": "ad", "source_id": "120000000000000", "source_url": "https://fb.me/exemplo",
    "headline": "Cobrança indevida no cartão", "ctwa_clid": "ARAkLm-exemplo"}'::jsonb,
  'the referral is kept on the conversation, with nothing of the person');

select tests.sign_in(tests.id('person_a'));
select is((select from_ad from api.conversations_list('todas', 1)), true, 'the list says it came from an ad');
select is(api.conversation_thread(tests.id('conv')) #>> '{ad,headline}', 'Cobrança indevida no cartão',
  'and the contact''s card names the ad');
select tests.sign_out();

select worker.turn_apply(tests.id('conv'), jsonb_build_object(
  'seen_until', (worker.turn_target(tests.id('conv')) ->> 'newest'), 'path', 'case', 'reply', 'Obrigado por contar.',
  'reply_mode', 'send', 'open_case', jsonb_build_object('area_id', tests.id('area_a'), 'summary', 'Cobrança em dobro.')),
  'https://onejur.exemplo');
select is((select origin from cases.cases where org_id = tests.id('firm_a')), 'ads',
  'a case OneJur opens from it has the origin ads');

-- ---------- No ad ----------

select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990002', 'contactName', 'Paulo Teste',
  'providerMessageId', 'wamid.2', 'kind', 'text', 'body', 'Bom dia.')));
select tests.keep('conv2', (select id from msg.conversations where wa_id = '5562999990002'));
select worker.turn_apply(tests.id('conv2'), jsonb_build_object(
  'seen_until', (worker.turn_target(tests.id('conv2')) ->> 'newest'), 'path', 'case', 'reply', 'Obrigado.',
  'reply_mode', 'send', 'open_case', jsonb_build_object('area_id', tests.id('area_a'), 'summary', 'Outro assunto.')),
  'https://onejur.exemplo');
select is((select origin from cases.cases where org_id = tests.id('firm_a') and origin <> 'ads'), 'conversation',
  'a conversation of no ad keeps the origin conversation');

-- ---------- The platform's usage ----------

select is((select count(*)::int from analytics.usage_events where kind like 'conversa.%'), 0,
  'the simulator''s conversations count nothing');
update msg.numbers set provider = 'meta' where org_id = tests.id('firm_a');
select api.whatsapp_deliver('meta', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990003', 'providerMessageId', 'wamid.3',
  'kind', 'text', 'body', 'Olá.', 'adReferral', jsonb_build_object('sourceType', 'ad', 'headline', 'Anúncio'))));
select api.whatsapp_deliver('meta', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990003', 'providerMessageId', 'wamid.4',
  'kind', 'text', 'body', 'Mais uma.')));
select results_eq($$ select kind, source, actor from analytics.usage_events where kind like 'conversa.%' order by kind $$,
  $$ values ('conversa.anuncio', 'meta', 'onejur'), ('conversa.nova', 'meta', 'onejur') $$,
  'a new conversation and one from an ad are usage, once each, by the provider');
select is((select count(*)::int from analytics.usage_events where kind like 'conversa.%' and source ~ '[0-9]'), 0,
  'with nothing of the person');

-- ---------- A firm testing ----------

select is(private.wait_counted(tests.id('conv')), true, 'a real number counts');
insert into core.firm_entitlements (org_id, plan_key, source, test_since)
values (tests.id('firm_a'), (select key from billing.plans order by key limit 1), 'courtesy', now())
on conflict (org_id) do update set test_since = excluded.test_since;
select is(private.wait_counted(tests.id('conv')), false, 'a firm testing counts no wait');

-- ---------- Nothing crosses firms ----------

select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from api.conversations_list('todas', 1)), 0, 'another firm sees none of it');
select tests.sign_out();

select * from finish();
