-- The firm's site (docs/PLANO.md F12; MK-055 to MK-066): the actions of the trail; what OneJur does on its own (a page
-- written and checked by the OAB's rule, an article, the build of a version, a site read as Google reads it, the firm's
-- domain seen pointing; family escritorio, counted apart for a test firm); the lines that wait for a person (the site
-- to publish, for who publishes; each lawyer's yes, for them; an article, for the lawyer who signs it; the domain's
-- entry and its e-mail entries, for who gave it); and the settings of the platform's domain and of the domain's reading.
insert into ref.audit_actions (action, actor_types, description) values
  ('site.build_asked', array['person'], 'Pediu ao OneJur para montar o site do escritório, ou para escrevê-lo de novo.'),
  ('site.page_head_saved', array['person'], 'Escreveu o título e a descrição de uma página do site para o Google.'),
  ('site.page_hidden', array['person'], 'Tirou do site a página de uma área.'),
  ('site.page_shown', array['person'], 'Pôs de volta no site a página de uma área.'),
  ('site.rewrite_asked', array['person'], 'Pediu ao OneJur para reescrever uma seção ou uma página do site.'),
  ('site.published', array['person'], 'Publicou o site do escritório, ou as mudanças desde a última publicação.'),
  ('site.taken_down', array['person'], 'Tirou do ar o site do escritório.'),
  ('site.member_agreed', array['person'], 'Disse sim para aparecer no site do escritório, com o texto que leu.'),
  ('site.member_withdrew', array['person'], 'Deixou de aparecer no site do escritório.'),
  ('site.article_asked', array['person'], 'Pediu um artigo do site sobre um assunto perguntado ao atendimento.'),
  ('site.topic_dismissed', array['person'], 'Deixou de lado um assunto para os artigos do site.'),
  ('site.article_approved', array['person'], 'Aprovou, como o advogado que assina, um artigo do site.'),
  ('site.article_returned', array['person'], 'Devolveu ao OneJur um artigo do site, com o que mudar.'),
  ('site.article_withdrawn', array['person'], 'Tirou um artigo do site.'),
  ('site.article_author_set', array['person'], 'Deu a outro advogado um artigo do site para assinar.'),
  ('site.domain_set', array['person'], 'Deu o domínio próprio do escritório para o site.'),
  ('site.domain_removed', array['person'], 'Tirou o domínio próprio do site do escritório.'),
  ('site.diagnosis_asked', array['person'], 'Pediu a leitura de um site agora.')
on conflict (action) do update set actor_types = excluded.actor_types, description = excluded.description;

insert into ref.work_kinds (kind, minutes, description, family, position, decision) values
  ('site.page_written', 30, 'Escreveu uma página do site do escritório e a conferiu pela regra da OAB.', 'escritorio',
    1300, null),
  ('site.article_written', 60, 'Escreveu um artigo do site do escritório e o conferiu pela regra da OAB.',
    'escritorio', 1310, null),
  ('site.built', 20, 'Montou os arquivos do site do escritório para publicar.', 'escritorio', 1320, null),
  ('site.diagnosed', 45, 'Leu um site como o Google e as IAs de busca leem, e disse o que corrigir.', 'escritorio',
    1330, null),
  ('site.domain_pointed', 5, 'Viu o domínio do escritório apontar para o site e o montou de novo com ele.',
    'escritorio', 1340, null)
on conflict (kind) do update set minutes = excluded.minutes, description = excluded.description,
  family = excluded.family, position = excluded.position, decision = excluded.decision;

-- The platform's domain for the firms' sites (D11, the owner's; the operator writes it once it exists: null until
-- then, and nothing is published), how often OneJur reads a domain that waits for its entry and one already live, and
-- how many versions of a site are kept.
insert into ref.settings (key, value) values
  ('site_domain', '{"host": null}'::jsonb),
  ('site_work', '{"domain_wait_minutes": 10, "domain_live_hours": 24, "builds_kept": 2}'::jsonb)
on conflict (key) do nothing;

insert into ref.attention_kinds (kind, grp, icon, message_key, for_functions, needs, place, predicate) values
  ('site.publicar', 'escritorio', 'site', 'marketing.attention_site_publish', null, array['manages', 'decides'],
    '/marketing/site', 'private.attention_site_publish()'::regprocedure),
  ('site.membro', 'escritorio', 'pessoa', 'marketing.attention_site_member', null, '{}', '/settings/atuacao',
    'private.attention_site_member()'::regprocedure),
  ('site.artigo', 'trabalho', 'peca', 'marketing.attention_site_article', null, '{}', '/marketing/site',
    'private.attention_site_article()'::regprocedure),
  ('site.dominio_entrada', 'escritorio', 'site', 'marketing.attention_site_domain_entry', null, '{}',
    '/marketing/site', 'private.attention_site_domain_entry()'::regprocedure),
  ('site.dominio_email', 'escritorio', 'site', 'marketing.attention_site_domain_mail', null, '{}',
    '/marketing/site', 'private.attention_site_domain_mail()'::regprocedure)
on conflict (kind) do update set grp = excluded.grp, icon = excluded.icon, message_key = excluded.message_key,
  for_functions = excluded.for_functions, needs = excluded.needs, place = excluded.place,
  predicate = excluded.predicate;

-- The files of a version of the firm's site, in one ZIP (its pages, the logo and the photos of who agreed to show one,
-- each image at most 2 MB): kept while the version is one of the last two.
insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description) values
  ('site_build', false, 52428800, array['application/zip'], null,
   'Os arquivos de uma versão do site do escritório, que o OneJur montou para publicar.')
on conflict (purpose) do nothing;
