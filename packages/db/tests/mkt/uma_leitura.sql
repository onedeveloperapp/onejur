-- One reading of the questions a week (docs/PLANO.md F12; MK-A15), with two firms: the Conteúdo and the firm's site
-- read the attendance's questions of an area through the same reading of the week (mkt.asked_topics, mkt.topics_read),
-- whichever asks first; the other finds it made and asks the AI nothing again; and nothing crosses firms.
select plan(8);

select tests.two_firms();
insert into core.firm_areas (org_id, law_area, name, source) values
  (tests.id('firm_a'), 'familia', 'Família', 'person'), (tests.id('firm_a'), 'trabalhista', 'Trabalhista', 'person'),
  (tests.id('firm_b'), 'familia', 'Família', 'person');

-- Firm A sets up its Conteúdo first and asks its site after; firm B the other way round.
select tests.sign_in(tests.id('person_a'));
select api.content_settings_save('{"instagram": "@exemplo.a", "per_week": "3"}'::jsonb);
select api.site_start(null);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select api.site_start(null);
select api.content_settings_save('{"instagram": "@exemplo.b", "per_week": "3"}'::jsonb);
select tests.sign_out();
-- The site's week is due now.
update site.sites set week_at = now() - interval '1 minute';
delete from ops.jobs where kind = 'mkt.topics_read';

select tests.as_worker();
select is(worker.content_readings_open(tests.id('firm_a')), 2, 'the Conteúdo opens the week''s reading of each area');
select is(worker.site_weekly(tests.id('firm_a')), 'week', 'the site''s week runs after it');
select tests.sign_out();
select is((select count(*)::int from mkt.asked_topics where org_id = tests.id('firm_a')), 2,
  'and reads through the same readings: one an area and week');
select is((select count(*)::int from ops.jobs where kind = 'mkt.topics_read' and org_id = tests.id('firm_a')), 2,
  'one reading of the AI an area, for both');

select tests.as_worker();
select is(worker.site_weekly(tests.id('firm_b')), 'week', 'the site asks first in firm B');
select is(worker.content_readings_open(tests.id('firm_b')), 0, 'the Conteúdo finds the week''s reading made');
select tests.sign_out();
select is((select count(*)::int from ops.jobs where kind = 'mkt.topics_read' and org_id = tests.id('firm_b')), 1,
  'and asks the AI nothing again');
select is((select count(*)::int from mkt.asked_topics t join core.firm_areas a on a.id = t.area_id
           where a.org_id <> t.org_id), 0, 'no reading crosses firms');

select * from finish();
