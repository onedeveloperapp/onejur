-- The Funil's meetings and referrals (D37, approved on 2026-12-18; parity MK-080, MK-081), with two firms: the month's
-- meetings with an area's people, held and set, counted by the one rule the Agenda's cut by area reads (a cancelled
-- one, one of another month and one of a person of another area never); the people referred to a colleague in the
-- month, each once however many referrals, the whole firm's; the Atendente's list of the month with the same count;
-- the Agenda's meetings say the areas they are of; nothing crosses firms.
select plan(14);

select set_config('tests.month', date_trunc('month', private.brasilia_today())::date::text, false);
select set_config('tests.last', (current_setting('tests.month')::date - interval '1 month')::date::text, false);
select set_config('tests.at', (private.brasilia_start(current_setting('tests.month')::date) + interval '1 hour')::text,
  false);
select set_config('tests.last_at', (private.brasilia_start(current_setting('tests.last')::date) + interval '2 days')::text,
  false);
select tests.two_firms();

insert into core.firm_areas (org_id, law_area, name, source) values
  (tests.id('firm_a'), 'familia', 'Família', 'person'), (tests.id('firm_a'), 'trabalhista', 'Trabalhista', 'person'),
  (tests.id('firm_b'), 'familia', 'Família', 'person');
select tests.keep('fam', (select id from core.firm_areas where org_id = tests.id('firm_a') and law_area = 'familia'));
select tests.keep('trab', (select id from core.firm_areas where org_id = tests.id('firm_a') and law_area = 'trabalhista'));
select tests.keep('fam_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));
select private.funnel_stages_ensure(x) from unnest(array[tests.id('fam'), tests.id('trab'), tests.id('fam_b')]) x;

insert into msg.numbers (org_id, provider, phone_number_id, display_phone) values
  (tests.id('firm_a'), 'simulator', 'sim-d37-a', '5562900000371'),
  (tests.id('firm_b'), 'simulator', 'sim-d37-b', '5562900000372');
insert into msg.conversations (org_id, number_id, wa_id, profile_name)
select tests.id(v.firm), n.id, v.wa, v.name
from (values ('firm_a', 'sim-d37-a', '5562999993701', 'Ana Família Teste'),
             ('firm_a', 'sim-d37-a', '5562999993702', 'Beto Trabalho Teste'),
             ('firm_a', 'sim-d37-a', '5562999993703', 'Cris Previdência Teste'),
             ('firm_a', 'sim-d37-a', '5562999993704', 'Duda Duas Áreas Teste'),
             ('firm_b', 'sim-d37-b', '5562999993705', 'Elis Do Outro Teste')) v(firm, number, wa, name)
join msg.numbers n on n.phone_number_id = v.number;
select tests.keep('ana', (select id from msg.conversations where wa_id = '5562999993701'));
select tests.keep('beto', (select id from msg.conversations where wa_id = '5562999993702'));
select tests.keep('cris', (select id from msg.conversations where wa_id = '5562999993703'));
select tests.keep('duda', (select id from msg.conversations where wa_id = '5562999993704'));
select tests.keep('elis', (select id from msg.conversations where wa_id = '5562999993705'));

-- Ana's card in Família, Beto's in Trabalhista, Elis's in firm B's Família.
insert into mkt.funnel_cards (org_id, area_id, conversation_id, opened_at, stage_id, furthest_stage_id, rule_version, origin)
select tests.id(v.firm), tests.id(v.area), tests.id(v.conv), now(), s.id, s.id, 'funil-v1', 'organic'
from (values ('firm_a', 'fam', 'ana'), ('firm_a', 'trab', 'beto'), ('firm_b', 'fam_b', 'elis')) v(firm, area, conv)
join mkt.funnel_stages s on s.area_id = tests.id(v.area) and s.key = 'novo_contato';

-- This month: Ana's meeting held, one set and one cancelled; Beto's set; Cris's set (no card). Last month: Ana's set.
-- Firm B: Elis's set.
insert into work.client_meetings (org_id, conversation_id, status, starts_at, ends_at, mode, outcome, cancelled_at)
select tests.id(v.firm), tests.id(v.conv), v.status, v.at::timestamptz, v.at::timestamptz + interval '30 minutes',
       'call', case when v.status = 'done' then 'seguir' end, case when v.status = 'cancelled' then now() end
from (values ('firm_a', 'ana', 'done', current_setting('tests.at')),
             ('firm_a', 'ana', 'scheduled', current_setting('tests.at')),
             ('firm_a', 'ana', 'cancelled', current_setting('tests.at')),
             ('firm_a', 'beto', 'scheduled', current_setting('tests.at')),
             ('firm_a', 'cris', 'scheduled', current_setting('tests.at')),
             ('firm_a', 'ana', 'scheduled', current_setting('tests.last_at')),
             ('firm_b', 'elis', 'scheduled', current_setting('tests.at'))) v(firm, conv, status, at);

-- Referrals: Cris this month and last month, Duda twice this month; firm B's Elis this month.
insert into msg.colleagues (org_id, name, oab_uf, oab_number, city, phone) values
  (tests.id('firm_a'), 'Colega Exemplo Teste', 'GO', '12345', 'Goiânia', '6299990000'),
  (tests.id('firm_b'), 'Colega Do Outro Teste', 'GO', '54321', 'Goiânia', '6299990001');
insert into msg.referrals (org_id, conversation_id, colleague_id, law_area, chosen_by, created_at)
select tests.id(v.firm), tests.id(v.conv), c.id, v.area, 'first', v.at::timestamptz
from (values ('firm_a', 'cris', 'previdenciario', current_setting('tests.at')),
             ('firm_a', 'cris', 'previdenciario', current_setting('tests.last_at')),
             ('firm_a', 'duda', 'previdenciario', current_setting('tests.at')),
             ('firm_a', 'duda', 'tributario', (current_setting('tests.at')::timestamptz + interval '1 hour')::text),
             ('firm_b', 'elis', 'previdenciario', current_setting('tests.at'))) v(firm, conv, area, at)
join msg.colleagues c on c.org_id = tests.id(v.firm);

-- ---------- The Funil's top ----------

select tests.sign_in(tests.id('person_a'));
select is(api.funnel_board(tests.id('fam'), current_setting('tests.month')::date) #> '{numbers,meetings}',
  '{"done": 1, "scheduled": 1}'::jsonb,
  'Família counts its person''s meetings of the month, held and set, never the cancelled one');
select is(api.funnel_board(tests.id('trab'), current_setting('tests.month')::date) #> '{numbers,meetings}',
  '{"done": 0, "scheduled": 1}'::jsonb, 'each area its own people''s, and a person with no card in none');
select is(api.funnel_board(tests.id('fam'), current_setting('tests.last')::date) #> '{numbers,meetings}',
  '{"done": 0, "scheduled": 1}'::jsonb, 'a month counts the meetings that start in it');
select is((api.funnel_board(tests.id('fam'), current_setting('tests.month')::date) ->> 'referred')::int, 2,
  'the people referred in the month, each once however many referrals');
select is((api.funnel_board(tests.id('trab'), current_setting('tests.month')::date) ->> 'referred')::int, 2,
  'the whole firm''s, whatever area is on screen');
select is((api.funnel_board(tests.id('fam'), current_setting('tests.last')::date) ->> 'referred')::int, 1,
  'and of the month asked');

-- ---------- The Atendente's list of the month ----------

select is((api.referrals_month(current_setting('tests.month')::date) ->> 'people')::int, 2,
  'the Atendente''s list counts what the Funil''s line says');
select results_eq(
  $$ select x ->> 'contact', jsonb_array_length(x -> 'lines')
     from jsonb_array_elements(api.referrals_month(current_setting('tests.month')::date) -> 'items') x $$,
  $$ values ('Duda Duas Áreas Teste', 2), ('Cris Previdência Teste', 1) $$,
  'one line per person, newest first, with each referral of the month');
select is(api.referrals_month(current_setting('tests.month')::date) #>> '{items,0,lines,1,colleague}',
  'Colega Exemplo Teste', 'each referral with its colleague');
select is(api.referrals_month(null), null, 'no month, no list');
select tests.sign_out();

-- ---------- The Agenda's meetings say their areas ----------

select results_eq(
  $$ select v.profile_name, coalesce((select string_agg(a ->> 'name', ', ') from jsonb_array_elements(m -> 'areas') a), '')
     from jsonb_array_elements(private.agenda_items(tests.id('firm_a'), current_setting('tests.month')::date,
                                (current_setting('tests.month')::date + interval '1 month' - interval '1 day')::date,
                                true) -> 'meetings') m
     join msg.conversations v on v.id = (m ->> 'conversation_id')::uuid
     order by v.profile_name, m ->> 'status' $$,
  $$ values ('Ana Família Teste', 'Família'), ('Ana Família Teste', 'Família'),
            ('Beto Trabalho Teste', 'Trabalhista'), ('Cris Previdência Teste', '') $$,
  'each meeting of the Agenda with the Funil''s areas it is of, by the same rule');

-- ---------- Nothing crosses firms ----------

select tests.sign_in(tests.id('person_b'));
select is(api.funnel_board(tests.id('fam_b'), current_setting('tests.month')::date) #> '{numbers,meetings}',
  '{"done": 0, "scheduled": 1}'::jsonb, 'firm B counts its own meetings');
select is(api.referrals_month(current_setting('tests.month')::date) #>> '{items,0,contact}', 'Elis Do Outro Teste',
  'and lists its own referrals only');
select tests.sign_out();
select is(api.referrals_month(current_setting('tests.month')::date), null, 'nobody signed in reads nothing');

select * from finish();
