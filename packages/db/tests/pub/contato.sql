-- The site's contact and its console (docs/PLANO.md F8; parity SP-002, SP-012, SP-013, SP-030, SP-031): a visitor's
-- message is kept and told to the operators through the queue, the network only as an HMAC, five an hour from one
-- network; the operator alone reads the contacts, marks one answered, deletes one with the reason (the trail keeps why,
-- never the message), and writes the company and the site's main action; the frame of every page reads them.
select plan(13);

select tests.operator();
select tests.two_firms();
set local role app_server;
select is(api.site_contact('Ana Souza Teste', 'ana@exemplo.test', 'Quero ver o sistema no meu escritório.', repeat('a', 64)),
  'sent', 'a visitor writes to the team');
select throws_ok($$ select api.site_contact('A', 'ana@exemplo.test', 'Oi', null) $$, '22023', 'contact_invalid',
  'a name too short is refused');
select api.site_contact('Ana Souza Teste', 'ana@exemplo.test', 'De novo ' || n, repeat('a', 64)) from generate_series(1, 4) n;
select is(api.site_contact('Ana Souza Teste', 'ana@exemplo.test', 'A sexta mensagem.', repeat('a', 64)), 'too_many',
  'at most five an hour from one network');
select is(api.site_frame() ->> 'stage', 'contact', 'the site''s main action is the contact until there is a price');
reset role;
select is((select count(*)::int from pub.leads), 5, 'the contacts are kept');
select is((select count(*)::int from ops.outbound_notices where kind = 'pub.contact' and recipient = 'operators'), 5,
  'each told to the operators, reserved before it is sent');
select is((select count(*)::int from ops.jobs where kind = 'ops.email_send'), 5, 'through the queue');
select ok(worker.contact_notice_read((select id from pub.leads limit 1)) ? 'message', 'the e-mail reads the message at the send');

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.site_leads(1) $$, '42501', null, 'a person of a firm reads no contact');
select tests.sign_out();
select tests.as_operator();
select is((admin.site_leads(1) ->> 'waiting')::int, 5, 'the operator reads them, waiting for an answer');
select lives_ok($$ select admin.site_lead_delete((select (x ->> 'id')::uuid from jsonb_array_elements(admin.site_leads(1) -> 'items') x limit 1), 'Pediu para apagar.') $$,
  'and deletes one with the reason');
select is(admin.site_settings_save('Empresa Exemplo Ltda.', '11.222.333/0001-81', 'Goiânia', 'contact'), 'changed',
  'the company that runs it is written');
select tests.sign_out();
select is(api.site_frame() -> 'company' ->> 'cnpj', '11222333000181', 'and the frame of every page reads it');

select * from finish();
