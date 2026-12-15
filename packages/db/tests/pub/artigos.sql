-- The help and the blog as the operator's articles (docs/PLANO.md F8; parity SP-007, SP-008, SP-028, SP-029, SP-A14;
-- D13): only the operator at aal2 writes, publishes, orders and deletes them, each act on the record; the server reads
-- only what is published, a draft never; the frame's links follow the first published article of each; a published
-- article keeps its address; a category with articles is not deleted.
select plan(31);

select tests.two_firms();
select tests.operator();
create temp table kept (k text primary key, v text);
grant select, insert, update on kept to public;

-- A person of a firm, and the server, reach none of it but what is published.
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.articles() $$, '42501', null, 'a person of a firm reads no article of the console');
select throws_ok($$ select admin.article_group_save(null, 'primeiros-passos', 'Primeiros passos') $$, '42501', null,
  'nor writes one');
select tests.sign_out();
set local role app_server;
select throws_ok($$ select count(*) from pub.articles $$, '42501', null, 'the server reads no table of pub directly');
select is(api.site_frame() ->> 'help', 'false', 'with no article the help''s link is hidden');
reset role;

-- The operator writes a category and an article: a draft is nowhere on the site.
select tests.as_operator();
insert into kept select 'group', admin.article_group_save(null, 'primeiros-passos', 'Primeiros passos') ->> 'id';
select throws_ok($$ select admin.article_save(null, 'help', 'como-entrar', 'Como entrar', 'Do convite ao primeiro acesso, com o segundo fator.', 'Texto.', null, null, null) $$,
  '22023', 'article_group_required', 'a help article has its category');
insert into kept select 'help', admin.article_save(null, 'help', 'como-entrar', 'Como entrar',
  'Do convite ao primeiro acesso, com o segundo fator.', '', (select v::uuid from kept where k = 'group'), 'Ninguém', '{x}') ->> 'id';
select throws_ok($$ select admin.article_publish((select v::uuid from kept where k = 'help'), true) $$,
  '22023', 'article_body_empty', 'an article with no text is not published');
select is(admin.article_save((select v::uuid from kept where k = 'help'), 'blog', 'como-entrar', 'Como entrar',
  'Do convite ao primeiro acesso, com o segundo fator.', E'## O convite\n\nAbra o link do e-mail.',
  (select v::uuid from kept where k = 'group'), null, null) ->> 'live', 'false', 'a draft written again changes nothing on the site');
select is((admin.article((select v::uuid from kept where k = 'help')) ->> 'kind'), 'help', 'and its kind never changes');
select is((admin.article((select v::uuid from kept where k = 'help')) ->> 'author'), null, 'a help article has no author');
select tests.sign_out();
set local role app_server;
select is(jsonb_array_length(api.site_articles('help')), 0, 'the server reads no draft');
select is(api.site_article('help', 'como-entrar'), null, 'nor its page');
reset role;

-- Published: the day written by the command, the link shown, the page read with its text.
select tests.as_operator();
select is(admin.article_publish((select v::uuid from kept where k = 'help'), true) ->> 'live', 'true', 'published');
select throws_ok($$ select admin.article_save((select v::uuid from kept where k = 'help'), null, 'como-acessar', 'Como entrar', 'Do convite ao primeiro acesso, com o segundo fator.', 'Texto.', (select v::uuid from kept where k = 'group'), null, null) $$,
  '22023', 'article_slug_locked', 'a published article keeps its address');
select throws_ok($$ select admin.article_group_delete((select v::uuid from kept where k = 'group')) $$,
  '22023', 'article_group_not_empty', 'a category with articles is not deleted');
-- A post, and another older one.
insert into kept select 'post', admin.article_save(null, 'blog', 'o-que-mudou', 'O que mudou em dezembro',
  'As novidades do mês para os escritórios, em poucas linhas.', 'Texto do post.', null, 'Equipe',
  array['novidades', ' Novidades ', 'novidades', '']) ->> 'id';
insert into kept select 'old', admin.article_save(null, 'blog', 'primeiro-post', 'O primeiro post',
  'O começo do blog, com o que vem por aí para os escritórios.', 'Texto antigo.', null, null, null) ->> 'id';
select throws_ok($$ select admin.article_save(null, 'blog', 'o-que-mudou', 'Outro', 'Outra descrição com mais de vinte letras.', '', null, null, null) $$,
  '23505', 'article_slug_taken', 'two posts never share an address');
select is((admin.article((select v::uuid from kept where k = 'post')) -> 'tags'), '["novidades", "Novidades"]'::jsonb,
  'each tag once, as typed, the blank ones dropped');
select admin.article_publish((select v::uuid from kept where k = 'post'), true);
select admin.article_publish((select v::uuid from kept where k = 'old'), true);
select tests.sign_out();
update pub.articles set published_at = published_at - interval '3 days' where slug = 'primeiro-post';
select ok((select published_at is not null from pub.articles where slug = 'como-entrar'), 'the day of publication is written');

set local role app_server;
select is(api.site_frame() ->> 'help', 'true', 'the help''s link shows with its first article');
select is(api.site_article('help', 'como-entrar') ->> 'body', E'## O convite\n\nAbra o link do e-mail.', 'the page reads its text');
select is((select jsonb_agg(x ->> 'slug') from jsonb_array_elements(api.site_articles('blog')) x),
  '["o-que-mudou", "primeiro-post"]'::jsonb, 'the blog newest first');
select ok(not (api.site_articles('blog') -> 0 ? 'body'), 'the lists bring no text');
select is(jsonb_array_length(api.site_article_map()), 3, 'the site''s map has every published article');
reset role;

-- Neighbours: up to four of the same category, never itself; the order the operator sets.
select tests.as_operator();
select admin.article_publish((admin.article_save(null, 'help', 'artigo-' || n, 'Artigo ' || n,
  'Um artigo da categoria para conferir os vizinhos.', 'Texto ' || n, (select v::uuid from kept where k = 'group'),
  null, null) ->> 'id')::uuid, true)
from generate_series(1, 5) n;
select is(admin.article_move((select (x ->> 'id')::uuid from jsonb_array_elements(admin.articles() -> 'articles') x where x ->> 'slug' = 'artigo-1'), -1) ->> 'live', 'true',
  'a help article moves up in its category');
select is(admin.article_move((select (x ->> 'id')::uuid from jsonb_array_elements(admin.articles() -> 'articles') x where x ->> 'slug' = 'artigo-1'), -1) ->> 'changed', 'false',
  'and stays at the top');
select throws_ok($$ select admin.article_move((select v::uuid from kept where k = 'post'), 1) $$, '22023', 'invalid',
  'a post is not moved: the blog goes newest first');
select tests.sign_out();
set local role app_server;
select is((select jsonb_agg(x ->> 'slug') from jsonb_array_elements(api.site_articles('help')) x) -> 0, '"artigo-1"'::jsonb,
  'the site reads the order the operator set');
select is(jsonb_array_length(api.site_article('help', 'artigo-1') -> 'neighbours'), 4, 'up to four neighbours');
select ok(not (api.site_article('help', 'artigo-1') -> 'neighbours') @> '[{"slug": "artigo-1"}]', 'never itself');
reset role;

-- Taken off the site and deleted, each on the record.
select tests.as_operator();
select admin.article_publish((select v::uuid from kept where k = 'post'), false);
select is((admin.article_delete((select v::uuid from kept where k = 'old')) ->> 'live'), 'true',
  'a published article deleted leaves the site');
select tests.sign_out();
select is((select published_at from pub.articles where slug = 'o-que-mudou'), null, 'taken off, its day is cleared');
select is((select count(*)::int from ops.audit_events where action like 'admin.article%' and actor_type = 'operator'), 21,
  'every act that changed something is the operator''s, on the record');

select * from finish();
