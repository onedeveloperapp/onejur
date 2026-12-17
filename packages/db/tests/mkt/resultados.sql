-- The Results by channel (docs/PLANO.md F12; MK-036 to MK-038, FI-084, MK-A13), with two firms: a case comes by the
-- channel of the first card that became it, else by its own origin; a cost of marketing written by any command of the
-- books asks OneJur its channel at the end of the transaction (an entry that pays a bill never), which proposes it by
-- the firm's history, then the vendors' list by whole words (never "meta" alone), then the AI, three readings at most
-- and the AI's reason cleaned, a cost the AI cannot reach now waiting a day; the line "canal a confirmar" counts what
-- waits for a person; the page is only who reads the books' (the others read access none, and books not open, closed):
-- fees by cash on the firm's cases (a fee with no case nowhere, a cancelled one never, a case brought in counted),
-- cases closed are the ones opened in the period (never refused, brought in nor a test), an agency is a referral but
-- in the module's area, the costs are the whole firm's and count in a channel only once a person confirmed it, and
-- Indicação never takes one; confirming needs who enters in the books at aal2, audited with OneJur's proposal; the
-- channel of a page of bills; and firm B reads nothing of firm A.
select plan(61);

select set_config('tests.today', ((now() at time zone 'America/Sao_Paulo')::date)::text, true);
select set_config('tests.lm', (date_trunc('month', current_setting('tests.today')::date) - interval '1 month')::date::text,
  true);
select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');

insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'familia', 'Família', 'person') returning tests.keep('familia', id);
insert into core.firm_modules (org_id, module_key) values (tests.id('firm_a'), 'passageiro');
select tests.keep('pax', (select id from core.firm_areas where org_id = tests.id('firm_a') and law_area = 'passageiro'));
select private.funnel_stages_ensure(tests.id('familia'));
select tests.keep('novo', (select id from mkt.funnel_stages where area_id = tests.id('familia') and key = 'novo_contato'));

select tests.sign_in(tests.id('person_a'));
select api.fin_open_books((current_setting('tests.lm')::date - interval '2 months')::date);
select tests.keep('bank_a', api.fin_account_save(null, '{"kind": "bank", "name": "Conta principal"}'::jsonb));
select tests.sign_out();
select tests.keep('fees', (select id from fin.categories where org_id = tests.id('firm_a') and code = 'receita.contratuais'));
select tests.keep('mkt', (select id from fin.categories where org_id = tests.id('firm_a') and code = 'despesa.marketing'));
select tests.keep('rent', (select id from fin.categories where org_id = tests.id('firm_a') and code = 'despesa.aluguel'));

-- ---------- The channel of a case ----------

-- In the last whole month: an ad's card that became case 1; case 2 opened from an ad; 3 refused; 4 brought by the DJEN;
-- 5 of an agency in the module's area; 7 a test. Case 6 the month before.
insert into cases.cases (org_id, number, area_id, origin, stage, opened_by, opened_at, is_test) values
  (tests.id('firm_a'), 1, tests.id('familia'), 'conversation', 'documents', tests.id('person_a'),
   private.brasilia_start(current_setting('tests.lm')::date + 3), false),
  (tests.id('firm_a'), 2, tests.id('familia'), 'ads', 'documents', tests.id('person_a'),
   private.brasilia_start(current_setting('tests.lm')::date + 4), false),
  (tests.id('firm_a'), 3, tests.id('familia'), 'hand', 'refused', tests.id('person_a'),
   private.brasilia_start(current_setting('tests.lm')::date + 5), false),
  (tests.id('firm_a'), 4, tests.id('familia'), 'djen', 'filed', tests.id('person_a'),
   private.brasilia_start(current_setting('tests.lm')::date + 6), false),
  (tests.id('firm_a'), 5, tests.id('pax'), 'agency', 'documents', tests.id('person_a'),
   private.brasilia_start(current_setting('tests.lm')::date + 7), false),
  (tests.id('firm_a'), 6, tests.id('familia'), 'hand', 'documents', tests.id('person_a'),
   private.brasilia_start((current_setting('tests.lm')::date - interval '1 month')::date + 3), false),
  (tests.id('firm_a'), 7, tests.id('familia'), 'conversation', 'documents', tests.id('person_a'),
   private.brasilia_start(current_setting('tests.lm')::date + 8), true),
  (tests.id('firm_b'), 1, null, 'ads', 'documents', tests.id('person_b'),
   private.brasilia_start(current_setting('tests.lm')::date + 3), false);
select tests.keep('c' || number || case when org_id = tests.id('firm_b') then 'b' else '' end, id) from cases.cases;

insert into mkt.funnel_cards (org_id, area_id, opened_at, created_at, stage_id, furthest_stage_id, rule_version, origin)
values
  (tests.id('firm_a'), tests.id('familia'), private.brasilia_start(current_setting('tests.lm')::date + 2),
   private.brasilia_start(current_setting('tests.lm')::date + 2), tests.id('novo'), tests.id('novo'), 'funil-v1', 'ads'),
  (tests.id('firm_a'), tests.id('familia'), private.brasilia_start(current_setting('tests.lm')::date + 4),
   private.brasilia_start(current_setting('tests.lm')::date + 4), tests.id('novo'), tests.id('novo'), 'funil-v1', 'ads'),
  (tests.id('firm_a'), tests.id('familia'), private.brasilia_start(current_setting('tests.lm')::date + 5),
   private.brasilia_start(current_setting('tests.lm')::date + 5), tests.id('novo'), tests.id('novo'), 'funil-v1',
   'agency'),
  (tests.id('firm_a'), tests.id('familia'),
   private.brasilia_start((current_setting('tests.lm')::date - interval '1 month')::date + 2),
   private.brasilia_start((current_setting('tests.lm')::date - interval '1 month')::date + 2), tests.id('novo'),
   tests.id('novo'), 'funil-v1', 'organic');
select tests.keep('card_won', (select id from mkt.funnel_cards where org_id = tests.id('firm_a') and origin = 'ads'
                               order by created_at limit 1));
select private.funnel_card_ended(tests.id('card_won'), 'won', tests.id('c1'), null, null);

select is((select array_agg(coalesce(channel, '-') order by number) from cases.cases where org_id = tests.id('firm_a')),
  array['ads', 'ads', '-', '-', 'agency', '-', '-'],
  'a case comes by its first card''s channel, else by what its origin says, else none');

-- ---------- Fees by cash ----------

insert into fin.entries (org_id, account_id, kind, cents, category_id, case_id, occurred_on, competence_on,
                         cancelled_at, cancelled_reason) values
  (tests.id('firm_a'), tests.id('bank_a'), 'income', 300000, tests.id('fees'), tests.id('c1'),
   current_setting('tests.lm')::date + 9, current_setting('tests.lm')::date, null, null),
  (tests.id('firm_a'), tests.id('bank_a'), 'income', 100000, tests.id('fees'), tests.id('c1'),
   (current_setting('tests.lm')::date - interval '1 month')::date + 9,
   (current_setting('tests.lm')::date - interval '1 month')::date, null, null),
  (tests.id('firm_a'), tests.id('bank_a'), 'income', 50000, tests.id('fees'), tests.id('c4'),
   current_setting('tests.lm')::date + 9, current_setting('tests.lm')::date, null, null),
  (tests.id('firm_a'), tests.id('bank_a'), 'income', 180000, tests.id('fees'), tests.id('c5'),
   current_setting('tests.lm')::date + 9, current_setting('tests.lm')::date, null, null),
  (tests.id('firm_a'), tests.id('bank_a'), 'income', 70000, tests.id('fees'), null,
   current_setting('tests.lm')::date + 9, current_setting('tests.lm')::date, null, null),
  (tests.id('firm_a'), tests.id('bank_a'), 'income', 90000, tests.id('fees'), tests.id('c2'),
   current_setting('tests.lm')::date + 9, current_setting('tests.lm')::date, now(), 'Lançado em dobro');
insert into fin.bills (org_id, direction, counterparty, category_id, case_id, cents, due_on, competence_on)
values (tests.id('firm_a'), 'receive', 'Cliente Teste', tests.id('fees'), tests.id('c1'), 150000,
        current_setting('tests.today')::date + 10, current_setting('tests.today')::date);

-- ---------- The costs of marketing, and what OneJur proposes ----------

insert into fin.bills (org_id, direction, counterparty, description, category_id, cents, due_on, competence_on) values
  (tests.id('firm_a'), 'pay', 'Meta Platforms Ireland', 'Anúncios de dezembro', tests.id('mkt'), 100000,
   current_setting('tests.lm')::date + 10, current_setting('tests.lm')::date),
  (tests.id('firm_a'), 'pay', 'Ana Redatora', 'Artigos do blog', tests.id('mkt'), 60000,
   current_setting('tests.lm')::date + 12, current_setting('tests.lm')::date),
  (tests.id('firm_a'), 'pay', 'Hostinger', 'Hospedagem do site', tests.id('mkt'), 20000,
   current_setting('tests.lm')::date + 20, current_setting('tests.lm')::date),
  (tests.id('firm_a'), 'pay', 'Meta Consultoria Teste', null, tests.id('mkt'), 5000,
   current_setting('tests.today')::date + 20, current_setting('tests.today')::date),
  (tests.id('firm_a'), 'pay', 'Imobiliária Teste', null, tests.id('rent'), 250000,
   current_setting('tests.lm')::date + 5, current_setting('tests.lm')::date);
select tests.keep(case counterparty when 'Meta Platforms Ireland' then 'm1' when 'Ana Redatora' then 'm2'
                  when 'Hostinger' then 'm3' when 'Meta Consultoria Teste' then 'm5' else 'rent_bill' end, id)
from fin.bills where org_id = tests.id('firm_a') and direction = 'pay';
insert into fin.entries (org_id, account_id, kind, cents, category_id, counterparty, occurred_on, competence_on) values
  (tests.id('firm_a'), tests.id('bank_a'), 'expense', -50000, tests.id('mkt'), 'Fotógrafo Teste',
   current_setting('tests.lm')::date + 15, current_setting('tests.lm')::date),
  (tests.id('firm_a'), tests.id('bank_a'), 'expense', -40000, tests.id('mkt'), 'Google Ads',
   (current_setting('tests.lm')::date - interval '1 month')::date + 15,
   (current_setting('tests.lm')::date - interval '1 month')::date),
  (tests.id('firm_a'), tests.id('bank_a'), 'expense', -10000, tests.id('mkt'), 'Gráfica Teste',
   current_setting('tests.lm')::date + 16, current_setting('tests.lm')::date);
select tests.keep(case counterparty when 'Fotógrafo Teste' then 'e1' when 'Google Ads' then 'e2' else 'e3' end, id)
from fin.entries where org_id = tests.id('firm_a') and kind = 'expense';
set constraints all immediate;
set constraints all deferred;

select is((select array_agg(key order by key) from ops.jobs where kind = 'mkt.cost_channel_propose'),
  (select array_agg(k order by k) from unnest(array[
     'bill:' || tests.id('m1'), 'bill:' || tests.id('m2'), 'bill:' || tests.id('m3'), 'bill:' || tests.id('m5'),
     'entry:' || tests.id('e1'), 'entry:' || tests.id('e2'), 'entry:' || tests.id('e3')]) k),
  'each cost of marketing written asks OneJur its channel, whichever command wrote it; rent and fees do not');

-- Two bills of marketing paid by hand: their payments are entries of marketing that ask nothing of their own.
select tests.sign_in(tests.id('person_a'));
select lives_ok(format('select api.fin_bill_pay(%L, %L::jsonb)', tests.id('m1'), jsonb_build_object(
  'account_id', tests.id('bank_a'), 'paid_on', current_setting('tests.lm')::date + 10, 'cents', '100000',
  'way', 'whole')), 'the ad''s bill is paid in the month');
select lives_ok(format('select api.fin_bill_pay(%L, %L::jsonb)', tests.id('m2'), jsonb_build_object(
  'account_id', tests.id('bank_a'), 'paid_on', current_setting('tests.lm')::date + 12, 'cents', '60000',
  'way', 'whole')), 'and the writer''s');
select tests.sign_out();
set constraints all immediate;
set constraints all deferred;
select is((select count(*)::int from ops.jobs j join fin.bill_payments p on j.key = 'entry:' || p.entry_id::text
           where j.kind = 'mkt.cost_channel_propose'), 0,
  'an entry that pays a bill takes the bill''s channel and asks nothing of its own');

select is(private.marketing_plain('META Platforms, Ireland – Ltda.'), 'meta platforms ireland ltda',
  'the vendors'' list reads lower case, no accent, whole words');

-- The jobs are the worker's now.
delete from ops.jobs where kind = 'mkt.cost_channel_propose';
select tests.as_worker();
select is(worker.cost_channel_target('bill:' || tests.id('m1')) -> 'rule',
  '{"channel": "ads", "by": "vendor", "reason": "Meta"}'::jsonb, 'Meta is on the list of who sells ads, by its longest name');
select is(worker.cost_channel_target('bill:' || tests.id('m3')) -> 'rule',
  '{"channel": "general", "by": "vendor", "reason": "Hostinger"}'::jsonb, 'a host is a cost of every channel');
select is(worker.cost_channel_target('bill:' || tests.id('m5')) ->> 'rule', null,
  '"meta" alone is a word of Portuguese, never the vendor');
select is(worker.cost_channel_target('bill:' || tests.id('m2')) ->> 'payee', 'Ana Redatora',
  'what neither the history nor the list explains goes to the AI, with who charged');
select is(worker.cost_channel_target('entry:' || tests.id('m1')), null::jsonb, 'a key of the wrong kind reads nothing');
select is(worker.cost_channel_target('bill:' || tests.id('rent_bill')), null::jsonb, 'nor a bill that is not marketing');

select is(worker.cost_channel_proposed('bill:' || tests.id('m1'), 'ads', 'vendor', 'Meta'), 'proposed',
  'OneJur keeps its proposal by the list');
select is(worker.cost_channel_proposed('bill:' || tests.id('m2'), 'organic', 'ai',
  E'A descrição fala de artigos do blog — conteúdo do site!\n'), 'proposed', 'and the AI''s');
select tests.sign_out();
select is((select proposed_reason from mkt.cost_channels where bill_id = tests.id('m2')),
  'A descrição fala de artigos do blog, conteúdo do site.', 'its reason with no dash, no exclamation, one line');
select tests.as_worker();
select is(worker.cost_channel_proposed('bill:' || tests.id('m3'), 'general', 'vendor', 'Hostinger'), 'proposed',
  'the host''s');
select is(worker.cost_channel_proposed('entry:' || tests.id('e2'), 'ads', 'vendor', 'Google Ads'), 'proposed',
  'and the ad bought the month before');
select is(worker.cost_channel_proposed('bill:' || tests.id('m1'), 'organic', 'ai', 'Outra leitura'), 'decided',
  'a cost already proposed keeps its proposal');
select throws_ok(format('select worker.cost_channel_proposed(%L, %L, %L, null)', 'bill:' || tests.id('m5'), 'referral',
  'ai'), '22023', 'cost_channel_invalid', 'a referral never takes a cost (Estatuto da Advocacia, art. 34, IV)');

select is(worker.cost_channel_proposed('entry:' || tests.id('e1'), null, null, null), 'not_read',
  'a reading that gave nothing is one try');
select tests.sign_out();
select ok((select run_at > now() + interval '9 minutes' from ops.jobs
           where kind = 'mkt.cost_channel_propose' and key = 'entry:' || tests.id('e1') and state = 'queued'),
  'asked again ten minutes later');
select tests.as_worker();
select is(worker.cost_channel_proposed('entry:' || tests.id('e1'), null, null, null), 'not_read', 'two');
select is(worker.cost_channel_proposed('entry:' || tests.id('e1'), null, null, null), 'failed',
  'after the third, a person chooses');
select is(worker.cost_channel_proposed('entry:' || tests.id('e3'), null, null, null, true), 'held',
  'with the AI not available now, no try is spent');
select tests.sign_out();
select is((select ai_tries from mkt.cost_channels where entry_id = tests.id('e3')), 0::smallint, 'none');

select is((select (detail ->> 'count')::int from ops.attention where kind = 'mkt.canal_a_confirmar'
           and org_id = tests.id('firm_a')), 5,
  'the line counts what waits for a person: four proposals and the cost OneJur could not read');

select tests.keep('row_m1', (select id from mkt.cost_channels where bill_id = tests.id('m1')));
select set_config('tests.rows', (select string_agg(id::text, ',') from mkt.cost_channels
                                 where org_id = tests.id('firm_a')), true);

-- ---------- The page ----------

select tests.sign_in(tests.id('lawyer_a'));
select is(api.marketing_results(1, null), '{"access": "none"}'::jsonb,
  'who does not read the books reads that they do not');
select is(api.marketing_bill_channels(array[tests.id('m1')]), null::jsonb, 'nor the channel of a bill');
select throws_ok(format('select api.marketing_cost_channels_confirm(array[%L]::uuid[])', tests.id('row_m1')),
  '42501', 'not_allowed',
  'nor confirms one');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select is((select r -> 'period' ->> 'first' from (select api.marketing_results(1, null) as r) page), current_setting('tests.lm'), 'the last whole month');
select is((select r -> 'totals' from (select api.marketing_results(1, null) as r) page),
  '{"received": 530000, "received_before": 100000, "open": 150000, "cases": 3, "cases_before": 1, "leads": 3,
    "leads_before": 1, "test_cases": 1}'::jsonb,
  'fees by cash on the firm''s cases, the DJEN''s case counted, none with no case nor cancelled; three cases closed, and the test case left out said apart');
select is((select jsonb_agg(c order by c ->> 'key') from (select api.marketing_results(1, null) as r) page, jsonb_array_elements(r -> 'channels') c),
  '[{"key": "ads", "leads": 2, "leads_won": 1, "cases": 2, "received": 300000, "open": 150000, "cost": 0},
    {"key": "none", "leads": 0, "leads_won": 0, "cases": 0, "received": 50000, "open": 0, "cost": null},
    {"key": "referral", "leads": 1, "leads_won": 0, "cases": 1, "received": 180000, "open": 0, "cost": null}]'::jsonb,
  'one row per channel: the agency is a referral with every area, never a cost; a refused case and a test count nowhere');
select is((select r -> 'costs' from (select api.marketing_results(1, null) as r) page),
  '{"total": 220000, "before": 40000, "ads": 0, "organic": 0, "general": 0, "waiting": 220000}'::jsonb,
  'the costs are what left, and none counts in a channel before a person confirms it');
select is((select (r -> 'items' ->> 'waiting_count')::int from (select api.marketing_results(1, null) as r) page), 7,
  'seven costs wait for a channel, the one due ahead included');
select is((select r -> 'may' -> 'confirm' from (select api.marketing_results(1, null) as r) page), 'true'::jsonb, 'and this person confirms');
select is(jsonb_array_length(api.marketing_bill_channels(array[tests.id('m1'), tests.id('m3'), tests.id('rent_bill')])),
  2, 'a page of bills reads the channel of its bills of marketing only');

-- ---------- A person's word ----------

select tests.sign_out();
select tests.sign_in(tests.id('person_a'), 'aal1');
select throws_ok(format('select api.marketing_cost_channel_set(%L, %L, %L)', 'entry', tests.id('e1'), 'general'),
  '42501', 'factor_due', 'confirming needs the second factor');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.marketing_cost_channels_confirm(string_to_array(current_setting('tests.rows'), ',')::uuid[]),
  4, 'confirms as OneJur proposed what it proposed, never the one it could not read');
select is(api.marketing_cost_channel_set('entry', tests.id('e1'), 'general'), 'general', 'a person chooses that one');
select throws_ok(format('select api.marketing_cost_channel_set(%L, %L, %L)', 'bill', tests.id('m1'), 'referral'),
  '22023', 'invalid_data', 'Indicação never takes a cost');
select throws_ok(format('select api.marketing_cost_channel_set(%L, %L, %L)', 'bill', tests.id('rent_bill'), 'ads'),
  'P0002', 'cost_not_found', 'a bill that is not marketing has no channel');
select is((select count(*)::int from ops.audit_events where action = 'mkt.cost_channel_set'
           and org_id = tests.id('firm_a')), 5, 'each on the record');
select is((select metadata from ops.audit_events where action = 'mkt.cost_channel_set'
           and entity_id = tests.id('m2')::text),
  '{"after": "organic", "proposed": "organic", "proposed_by": "ai", "as_proposed": true}'::jsonb,
  'with what OneJur had proposed');
select is((select r -> 'costs' from (select api.marketing_results(1, null) as r) x),
  '{"total": 220000, "before": 40000, "ads": 100000, "organic": 60000, "general": 50000, "waiting": 10000}'::jsonb,
  'confirmed, each cost counts in its channel');
select is((select c from (select api.marketing_results(1, null) as r) x, jsonb_array_elements(x.r -> 'channels') c
           where c ->> 'key' = 'organic'),
  '{"key": "organic", "leads": 0, "leads_won": 0, "cases": 0, "received": 0, "open": 0, "cost": 60000}'::jsonb,
  'a channel with a cost and no case shows');
select tests.sign_out();
select ok(not exists (select 1 from ops.attention where kind = 'mkt.canal_a_confirmar' and org_id = tests.id('firm_a')),
  'nothing waits for a person: the line closes');

-- The firm's own history: a new bill of the same writer.
insert into fin.bills (org_id, direction, counterparty, category_id, cents, due_on, competence_on)
values (tests.id('firm_a'), 'pay', 'ANA  REDATORA', tests.id('mkt'), 30000, current_setting('tests.today')::date + 5,
        current_setting('tests.today')::date)
returning tests.keep('m4', id);
select tests.as_worker();
select is(worker.cost_channel_target('bill:' || tests.id('m4')) -> 'rule', '{"channel": "organic", "by": "history"}'::jsonb,
  'the channel a person confirmed before for the same payee comes first');
select tests.sign_out();

-- The net: a cost the AI could not reach is asked again a day later, never sooner.
delete from ops.jobs where kind = 'mkt.cost_channel_propose';
select tests.as_worker();
select is(worker.reconcile_cost_channel_propose(), 2, 'the net asks the costs with no proposal and no job: m4 and m5');
select tests.sign_out();
update mkt.cost_channels set ai_asked_at = now() - interval '2 days' where entry_id = tests.id('e3');
delete from ops.jobs where kind = 'mkt.cost_channel_propose';
select tests.as_worker();
select is(worker.reconcile_cost_channel_propose(), 3, 'and the one held, a day later');
select tests.sign_out();

-- ---------- An area ----------

select tests.sign_in(tests.id('person_a'));
select is((select c from (select api.marketing_results(1, tests.id('pax')) as r) x,
                        jsonb_array_elements(x.r -> 'channels') c),
  '{"key": "agency", "leads": 0, "leads_won": 0, "cases": 1, "received": 180000, "open": 0, "cost": null}'::jsonb,
  'in the module''s area the agency is its own channel');
select is((select r -> 'area' from (select api.marketing_results(1, tests.id('pax')) as r) x),
  jsonb_build_object('id', tests.id('pax'), 'name', 'Direito do Passageiro', 'module', true), 'the area is said');
select is((select r -> 'totals' ->> 'cases' from (select api.marketing_results(1, tests.id('familia')) as r) x), '2',
  'an area of the firm''s own counts its cases');
select is((select r -> 'costs' ->> 'total' from (select api.marketing_results(1, tests.id('familia')) as r) x), '220000',
  'and the costs stay the whole firm''s');
select is((select r -> 'period' ->> 'months' from (select api.marketing_results(3, null) as r) x), '3', 'three months');
select is((select r -> 'period' ->> 'compare_money' from (select api.marketing_results(3, null) as r) x), 'false',
  'the money of three months before is not compared: the books were not open all through them');
select is((select r -> 'period' ->> 'months' from (select api.marketing_results(7, null) as r) x), '1',
  'any other span is the last month');
select tests.sign_out();

-- ---------- Firm B ----------

select tests.sign_in(tests.id('person_b'));
select is(api.marketing_results(1, null), '{"access": "closed", "decides": true}'::jsonb,
  'books not open: who decides is led to open them');
select api.fin_open_books(current_setting('tests.today')::date);
select is((select r -> 'items' ->> 'waiting_count' from (select api.marketing_results(1, null) as r) x), '0',
  'firm B reads none of firm A''s costs');
select is(api.marketing_bill_channels(array[tests.id('m1')]), '[]'::jsonb, 'nor the channel of its bills');
select throws_ok(format('select api.marketing_cost_channel_set(%L, %L, %L)', 'bill', tests.id('m3'), 'ads'),
  'P0002', 'cost_not_found', 'nor gives one');
select is((select r -> 'totals' ->> 'cases' from (select api.marketing_results(1, null) as r) x), '1',
  'and counts its own case only');
select tests.sign_out();

select * from finish();
