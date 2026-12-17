-- 0146 · o_site_do_escritorio · onejur-f12 · 2026-12-17
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The firm's site (docs/PLANO.md F12; parity MK-055 to MK-066; the canvas "Site" DMBzpZKAfAUCTQuwD3xqYX, the operator's
-- concordo of 2026-12-07 with its six recommendations; ONE's 0384 and 0393, rewritten as commands, jobs and the mark
-- site). OneJur builds the firm's public site from what it already has and publishes it as static pages; a person
-- decides only what only a person decides:
-- * who publishes (who manages the firm's account, or a partner) asks OneJur to build it, with what the site should say
--   that OneJur does not know; OneJur draws the map from the firm's facts (@onejur/site), writes each page in blocks
--   (site.pagina), checks every text by the OAB's rule and mends it by the copy rules, and rewrites a block or a page a
--   person asks again (site.secao); the privacy page is the code's own text;
-- * each lawyer says on their own card whether they appear, with what, the text they read kept;
-- * from a subject people ask the attendance (mkt.asked_topics, the week's reading the Conteúdo has too), who publishes
--   asks an article signed by a lawyer who agreed to appear; OneJur writes it (site.artigo); only that lawyer's yes,
--   with the second factor, puts it on the site;
-- * who publishes publishes, with the second factor: the worker builds the static files of the version and keeps them
--   in the firm's bucket (the manifest here, never the bytes), and the server with the edge's folder writes the live one
--   to disk; the firm's own domain joins by a CNAME of www, read every ten minutes, its e-mail entries watched;
-- * each week OneJur reads the site the firm has, or the one it published: what blocks Google and the AI search
--   engines, what to fix, what to improve, accessibility and Google's three measures by Google's limits, never a score.
-- No form, no cookie, no tracker on the site; its WhatsApp button carries the greeting that makes the Funil's card say
-- Site (0136). The platform's domain for the sites is the operator's setting site_domain: without it nothing is
-- published and the screen offers the preview alone (D11, the owner's).
--
--   site.sites            one per firm, from the first ask (a diagnosis or the build): its label on the platform's
--                         domain, the stage stored when it changes (first, writing, assembled, published), the site the
--                         firm already has (for the diagnosis), what a person asked the site to say, the versions
--                         asked, published and on disk, a change after the last publication, the take-down,
--                         week_at, the instant of the site's week (site.weekly, I), and the fingerprint of the facts
--                         the map was last drawn from (a fact changed since is drawn again by the hourly net).
--   site.site_pages       the map's pages: each with its title and description for Google (OneJur's, or a person's
--                         that OneJur keeps), its words in blocks, the OAB rule's findings, where its writing stands,
--                         and a person's request to rewrite one block or the whole page.
--   site.site_members     who of the team agreed to appear, with what (the name and the registrations at the bar
--                         always, the photo only if they say so, the areas they choose), the text they read, its end,
--                         and when OneJur asked them.
--   site.site_articles    an article on a subject asked (the area and the subject's key of the week's reading), written
--                         by OneJur, signed by a lawyer who agreed to appear, live only with that lawyer's yes.
--   site.topic_dismissals a subject set aside by who publishes: offered again only when asked more than then.
--   site.site_domains     the firm's own domain (www), what OneJur read of its DNS (who serves it, its e-mail entries
--                         when given and at the last check, what the name points to) and where it stands;
--                         next_check_at is the instant of its next reading (site.domain_check, I).
--   site.site_builds      each publication's manifest: the address its pages name as their own, each file's path,
--                         type, size and hash; the files in one ZIP, a file of the firm of the purpose site_build,
--                         the last two versions kept.
--   site.site_diagnoses   a reading of a site (the firm's current one, or the one OneJur published): @onejur/presence's
--                         report, or why it could not be read.
create schema if not exists site;

create table site.sites (
  org_id uuid primary key references core.firms (id) on delete cascade,
  subdomain text not null,
  stage text not null default 'first',
  current_url text,
  current_from text,
  note text,
  build_asked_at timestamptz,
  build_asked_by uuid references core.profiles (id) on delete set null,
  publish_asked_version int not null default 0,
  publish_asked_by uuid references core.profiles (id) on delete set null,
  published_version int not null default 0,
  published_at timestamptz,
  published_by uuid references core.profiles (id) on delete set null,
  synced_version int not null default 0,
  synced_at timestamptz,
  changed_at timestamptz,
  taken_down_at timestamptz,
  taken_down_by uuid references core.profiles (id) on delete set null,
  week_at timestamptz,
  map_facts text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sites_subdomain check (subdomain ~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$'
    and subdomain not in ('www', 'app', 'api', 'admin', 'mail', 'smtp', 'onejur', 'site', 'sites', 'static', 'cdn',
                          'status', 'painel', 'beta', 'ns1', 'ns2', 'ftp', 'blog', 'ajuda', 'dev', 'staging')),
  constraint sites_stage check (stage in ('first', 'writing', 'assembled', 'published')
    and (stage = 'first') = (build_asked_at is null)),
  constraint sites_current check (
    (current_url is null
      or (char_length(current_url) <= 300 and current_url ~ '^https?://[a-z0-9.-]+\.[a-z]{2,}(/[^[:space:]]*)?$'))
    and (current_from is null or current_from in ('profile', 'email', 'person'))
    and ((current_url is null) = (current_from is null))),
  constraint sites_note check (note is null or (char_length(note) between 1 and 1000 and note = btrim(note))),
  constraint sites_versions check (published_version >= 0 and publish_asked_version >= published_version
    and synced_version >= 0 and synced_version <= published_version),
  constraint sites_published check ((published_version > 0) = (published_at is not null)),
  constraint sites_taken_down check (taken_down_at is null or published_version > 0),
  constraint sites_map_facts check (map_facts is null or map_facts ~ '^[0-9a-f]{32}$')
);
create unique index sites_subdomain on site.sites (subdomain);
create index sites_build_asked_by on site.sites (build_asked_by);
create index sites_publish_asked_by on site.sites (publish_asked_by);
create index sites_published_by on site.sites (published_by);
create index sites_taken_down_by on site.sites (taken_down_by);
-- The sites whose week is due (the net of site.weekly), and the publications waiting for their files and their disk.
create index sites_week_at on site.sites (week_at) where week_at is not null;
create index sites_publish_due on site.sites (updated_at) where publish_asked_version > published_version;
create index sites_sync_due on site.sites (published_at) where published_version > synced_version;

create table site.site_pages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references site.sites (org_id) on delete cascade,
  key text not null,
  role text not null,
  ref uuid,
  path text not null,
  title text not null,
  description text not null,
  head_by text not null default 'onejur',
  head_by_person uuid references core.profiles (id) on delete set null,
  hidden_at timestamptz,
  hidden_by uuid references core.profiles (id) on delete set null,
  gone_at timestamptz,
  content jsonb,
  content_state text not null default 'waiting',
  findings jsonb not null default '[]'::jsonb,
  run_id uuid references ai.runs (id) on delete set null,
  asked_at timestamptz not null default now(),
  written_at timestamptz,
  rewrite_block text,
  rewrite_request text,
  rewrite_by uuid references core.profiles (id) on delete set null,
  rewrite_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  unique (org_id, key),
  constraint site_pages_key check (key ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(key) <= 80),
  constraint site_pages_role check (role in ('inicio', 'area', 'equipe', 'contato', 'vagas', 'artigos', 'privacidade')),
  constraint site_pages_path check (path ~ '^/([a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*)?$'
    and char_length(path) <= 200),
  constraint site_pages_head check (char_length(btrim(title)) between 1 and 60 and title !~ '[[:cntrl:]]'
    and char_length(btrim(description)) between 1 and 155 and description !~ '[[:cntrl:]]'
    and head_by in ('onejur', 'person')),
  constraint site_pages_state check (content_state in ('waiting', 'written', 'failed')
    and (content_state <> 'written' or content is not null or role = 'privacidade')),
  constraint site_pages_content check (content is null or jsonb_typeof(content) = 'object'),
  constraint site_pages_findings check (jsonb_typeof(findings) = 'array'),
  constraint site_pages_hidden check (hidden_at is null or role = 'area'),
  constraint site_pages_rewrite check (
    (rewrite_request is null
      or (char_length(rewrite_request) between 3 and 600 and rewrite_request = btrim(rewrite_request)))
    and (rewrite_block is null or (rewrite_request is not null and rewrite_block ~ '^[a-z0-9_-]{1,40}$'))
    and ((rewrite_request is null) = (rewrite_at is null)))
);
-- The pages OneJur owes words (the net of site.page_write).
create index site_pages_waiting on site.site_pages (asked_at) where content_state = 'waiting' and gone_at is null;
create index site_pages_head_by_person on site.site_pages (head_by_person);
create index site_pages_hidden_by on site.site_pages (hidden_by);
create index site_pages_rewrite_by on site.site_pages (rewrite_by);
create index site_pages_run on site.site_pages (run_id);

create table site.site_members (
  org_id uuid not null references core.firms (id) on delete cascade,
  user_id uuid not null,
  title text,
  show_photo boolean not null default false,
  area_ids uuid[] not null default '{}',
  agreed_text text,
  agreed_at timestamptz,
  withdrawn_at timestamptz,
  asked_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (org_id, user_id),
  foreign key (user_id, org_id) references core.memberships (user_id, org_id) on delete cascade,
  constraint site_members_title check (title is null
    or (char_length(title) between 2 and 40 and title = btrim(title) and title !~ '[[:cntrl:]]')),
  constraint site_members_agreed check ((agreed_at is null) = (agreed_text is null)
    and (agreed_text is null or char_length(agreed_text) between 40 and 2000)
    and (agreed_at is null or title is not null)),
  constraint site_members_areas check (cardinality(area_ids) <= 50)
);
create unique index site_members_user on site.site_members (user_id);

create table site.site_articles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references site.sites (org_id) on delete cascade,
  area_id uuid references core.firm_areas (id) on delete set null,
  topic_key text,
  question text not null,
  asked int not null default 0,
  author_id uuid not null references core.profiles (id) on delete cascade,
  slug text,
  title text,
  description text,
  answer text,
  sections jsonb not null default '[]'::jsonb,
  sources jsonb not null default '[]'::jsonb,
  findings jsonb not null default '[]'::jsonb,
  state text not null default 'writing',
  return_note text,
  run_id uuid references ai.runs (id) on delete set null,
  asked_at timestamptz not null default now(),
  written_at timestamptz,
  approved_at timestamptz,
  approved_by uuid references core.profiles (id) on delete set null,
  published_version int,
  withdrawn_at timestamptz,
  withdrawn_by uuid references core.profiles (id) on delete set null,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  constraint site_articles_topic check ((topic_key is null or topic_key ~ '^[a-z0-9-]{2,80}$')
    and char_length(btrim(question)) between 3 and 160 and question !~ '[[:cntrl:]]' and asked >= 0),
  constraint site_articles_state check (state in ('writing', 'waiting', 'approved', 'failed', 'withdrawn')),
  constraint site_articles_written check (state in ('writing', 'failed', 'withdrawn')
    or (slug is not null and title is not null and description is not null and answer is not null)),
  constraint site_articles_slug check (slug is null or (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60)),
  constraint site_articles_head check ((title is null or char_length(title) between 5 and 110)
    and (description is null or char_length(description) between 1 and 155)),
  constraint site_articles_lists check (jsonb_typeof(sections) = 'array' and jsonb_typeof(sources) = 'array'
    and jsonb_typeof(findings) = 'array'),
  constraint site_articles_note check (return_note is null
    or (char_length(return_note) between 3 and 600 and return_note = btrim(return_note))),
  constraint site_articles_approved check ((state = 'approved') = (approved_at is not null)),
  constraint site_articles_withdrawn check ((state = 'withdrawn') = (withdrawn_at is not null))
);
create unique index site_articles_slug on site.site_articles (org_id, slug) where slug is not null and withdrawn_at is null;
-- One article at a time per subject of an area.
create unique index site_articles_topic on site.site_articles (org_id, area_id, topic_key)
  where topic_key is not null and state <> 'withdrawn';
-- The articles OneJur owes words (the net of site.article_write), and each firm's list.
create index site_articles_writing on site.site_articles (asked_at) where state = 'writing';
create index site_articles_org on site.site_articles (org_id, state, created_at desc);
create index site_articles_area on site.site_articles (area_id);
create index site_articles_author on site.site_articles (author_id);
create index site_articles_run on site.site_articles (run_id);
create index site_articles_approved_by on site.site_articles (approved_by);
create index site_articles_withdrawn_by on site.site_articles (withdrawn_by);
create index site_articles_created_by on site.site_articles (created_by);

create table site.topic_dismissals (
  org_id uuid not null references core.firms (id) on delete cascade,
  area_id uuid not null references core.firm_areas (id) on delete cascade,
  topic_key text not null,
  asked int not null,
  dismissed_by uuid references core.profiles (id) on delete set null,
  dismissed_at timestamptz not null default now(),
  primary key (org_id, area_id, topic_key),
  constraint topic_dismissals_key check (topic_key ~ '^[a-z0-9-]{2,80}$' and asked >= 0)
);
create index topic_dismissals_area on site.topic_dismissals (area_id);
create index topic_dismissals_by on site.topic_dismissals (dismissed_by);

create table site.site_domains (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references site.sites (org_id) on delete cascade,
  host text not null,
  state text not null default 'waiting',
  dns_provider text,
  mx_before jsonb,
  mx_now jsonb,
  seen text,
  problem text,
  checked_at timestamptz,
  next_check_at timestamptz,
  pointing_at timestamptz,
  live_at timestamptz,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references core.profiles (id) on delete set null,
  unique (id, org_id),
  constraint site_domains_host check (char_length(host) <= 200
    and host ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?){2,}$'),
  constraint site_domains_state check (state in ('waiting', 'pointing', 'live')),
  constraint site_domains_text check ((seen is null or char_length(seen) <= 300)
    and (problem is null or problem in ('elsewhere', 'apex', 'no_answer'))
    and (dns_provider is null or char_length(dns_provider) <= 80)),
  constraint site_domains_mx check ((mx_before is null or jsonb_typeof(mx_before) = 'array')
    and (mx_now is null or jsonb_typeof(mx_now) = 'array')),
  constraint site_domains_removed check (removed_at is null or next_check_at is null)
);
create unique index site_domains_host on site.site_domains (host) where removed_at is null;
create unique index site_domains_org on site.site_domains (org_id) where removed_at is null;
-- The domains whose reading is due (the net of site.domain_check).
create index site_domains_due on site.site_domains (next_check_at) where removed_at is null;
create index site_domains_created_by on site.site_domains (created_by);
create index site_domains_removed_by on site.site_domains (removed_by);

create table site.site_builds (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references site.sites (org_id) on delete cascade,
  version int not null,
  origin text not null,
  file_id uuid not null,
  files jsonb not null,
  file_count int not null,
  bytes bigint not null,
  built_at timestamptz not null default now(),
  unique (id, org_id),
  unique (org_id, version),
  -- A version goes with its file: the firm's erasure and the pruning of old versions forget the file first.
  foreign key (file_id, org_id) references docs.files (id, org_id) on delete cascade,
  constraint site_builds_origin check (origin ~ '^https://[a-z0-9.-]+$' and char_length(origin) <= 220),
  constraint site_builds_files check (jsonb_typeof(files) = 'array' and file_count between 1 and 500
    and file_count = jsonb_array_length(files) and bytes between 1 and 50000000 and version >= 1)
);
create index site_builds_file on site.site_builds (file_id, org_id);

create table site.site_diagnoses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references site.sites (org_id) on delete cascade,
  url text not null,
  of_site text not null,
  asked_by uuid references core.profiles (id) on delete set null,
  state text not null default 'waiting',
  result jsonb,
  problem text,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, org_id),
  constraint site_diagnoses_url check (char_length(url) <= 300
    and url ~ '^https?://[a-z0-9.-]+\.[a-z]{2,}(/[^[:space:]]*)?$'),
  constraint site_diagnoses_of check (of_site in ('current', 'onejur')),
  constraint site_diagnoses_state check (state in ('waiting', 'done', 'failed')
    and (state <> 'done' or result is not null) and (state = 'waiting') = (checked_at is null)),
  constraint site_diagnoses_problem check (problem is null or problem ~ '^[a-z_]{2,40}$')
);
-- One reading at a time per firm.
create unique index site_diagnoses_waiting on site.site_diagnoses (org_id) where state = 'waiting';
create index site_diagnoses_org on site.site_diagnoses (org_id, created_at desc);
create index site_diagnoses_asked_by on site.site_diagnoses (asked_by);

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('site.sites', 'marks', 'site', 'org_id', null, null, null, true),
  ('site.site_pages', 'marks', 'site', 'org_id', null, null, null, true),
  ('site.site_members', 'marks', 'site', 'org_id', null, null, null, true),
  ('site.site_articles', 'marks', 'site', 'org_id', null, null, null, true),
  ('site.topic_dismissals', 'marks', 'site', 'org_id', null, null, null, true),
  ('site.site_domains', 'marks', 'site', 'org_id', null, null, null, true),
  ('site.site_builds', 'marks', 'site', 'org_id', null, null, null, true),
  ('site.site_diagnoses', 'marks', 'site', 'org_id', null, null, null, true);
