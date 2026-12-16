-- 0143 · conteudo · onejur-f12 · 2026-12-16
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The Conteúdo (docs/PLANO.md F12; parity MK-039 to MK-049; the canvas of the Conteúdo agreed on 2026-12-07; ONE's
-- 0383, 0390 and 0399, rewritten as rules in @onejur/rules/conteudo and jobs). The firm's posts, from the questions that
-- reach its attendance to a lawyer's approval. OneJur does the work and a person decides only what only a person
-- decides:
-- * each week OneJur reads, area by area, the questions written to the firm's attendance in the 30 days to the Sunday
--   before, and the doubts the area's script already answers, and keeps the subjects asked as ideas, with how many
--   asked and a few questions summed up, never a name, a phone, a CPF nor a lawsuit's number (mkt.asked_topics, the
--   job mkt.topics_read, the task conteudo.temas);
-- * OneJur puts the most asked ideas in the firm's next two weeks, as many as the firm publishes, on the days of a
--   fixed pattern (mkt.content_plan, the rule conteudo-v1), and writes each one's pauta in the voice the firm approved
--   for its attendance, checked by the OAB's rule (publicidade-v1) and rewritten where it finds something, measured
--   against the art and shortened where a slide would not fit, then read by the AI, which only points
--   (mkt.content_write, conteudo.pauta, conteudo.leitura_oab);
-- * five days before its day a written piece goes to the lawyer; when the Artes come, it goes to its art first;
-- * a lawyer of the firm approves, registered at the OAB, with the second factor, the one the firm listed if it
--   listed any, the texts recorded by their fingerprint; any change after it voids the approval;
-- * until OneJur publishes through the app at Meta, the firm publishes and pastes the post's link.
--
--   mkt.settings         the firm's typed settings of marketing (one row): for the Conteúdo, where it publishes (the
--                        address as the firm writes it; YouTube kept for when OneJur makes video), how many pieces a
--                        week (1 to 7), who approves (any lawyer of the firm at the OAB, or the ones listed) and from
--                        which areas (none: every area the firm has); content_since, when who decides first gave them,
--                        or content_off_at, the "Agora não" of the first time; plan_at, the instant OneJur plans the
--                        firm's weeks again (mkt.content_plan, I).
--   mkt.asked_topics     one reading a week of an area's questions: the 30 days read, the counts (never the
--                        messages), the subjects as OneJur kept them, which the firm's Site reads too (MK-A15), and
--                        its state (due, done, empty: nothing to read, failed: the AI never answered).
--   mkt.content_pieces   the pieces, in the board's columns (ideia, em_fila, produzindo, em_validacao, aguardando,
--                        publicado) or taken out (fora): the idea and where it came from, the day and the network,
--                        the pauta OneJur wrote and its check, what OneJur owes on its texts (work: write, rewrite as a
--                        person asked, shorten what the art did not fit; work_at, the instant it was owed, which the
--                        writing answers by), the art, the lawyer's approval and the publication.
create table mkt.settings (
  org_id uuid primary key references core.firms (id) on delete cascade,
  content_since timestamptz,
  content_off_at timestamptz,
  instagram text,
  linkedin text,
  youtube text,
  per_week smallint not null default 3,
  approvers text not null default 'any_lawyer',
  approver_ids uuid[] not null default '{}',
  area_ids uuid[],
  plan_at timestamptz,
  updated_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint settings_addresses check (
    (instagram is null or (char_length(instagram) between 2 and 200 and instagram !~ '[[:cntrl:][:space:]]'))
    and (linkedin is null or (char_length(linkedin) between 2 and 200 and linkedin !~ '[[:cntrl:][:space:]]'))
    and (youtube is null or (char_length(youtube) between 2 and 200 and youtube !~ '[[:cntrl:][:space:]]'))),
  constraint settings_content check (
    (content_since is null or instagram is not null or linkedin is not null)
    and (content_since is null or content_off_at is null)
    and (plan_at is null or content_since is not null)),
  constraint settings_per_week check (per_week between 1 and 7),
  constraint settings_approvers check (approvers in ('any_lawyer', 'listed') and cardinality(approver_ids) <= 50
    and (approvers = 'any_lawyer' or cardinality(approver_ids) >= 1)),
  constraint settings_areas check (area_ids is null or cardinality(area_ids) between 1 and 50)
);
create index settings_updated_by on mkt.settings (updated_by);
-- The firms whose weeks OneJur plans again now (the tick probes it).
create index settings_plan_at on mkt.settings (plan_at) where plan_at is not null;

create table mkt.asked_topics (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  area_id uuid not null references core.firm_areas (id) on delete cascade,
  period_from date not null,
  period_to date not null,
  conversations int not null default 0,
  messages int not null default 0,
  topics int not null default 0,
  subjects jsonb not null default '[]'::jsonb,
  state text not null default 'due',
  asked_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  unique (area_id, period_to),
  constraint asked_topics_state check (state in ('due', 'done', 'empty', 'failed')),
  constraint asked_topics_counts check (conversations >= 0 and messages >= 0 and topics >= 0
    and period_from <= period_to),
  constraint asked_topics_subjects check (jsonb_typeof(subjects) = 'array' and jsonb_array_length(subjects) <= 15
    and octet_length(subjects::text) <= 16000),
  constraint asked_topics_read check ((state in ('done', 'empty')) = (read_at is not null))
);
create index asked_topics_org on mkt.asked_topics (org_id, period_to desc);
create index asked_topics_due on mkt.asked_topics (created_at) where state = 'due';

create table mkt.content_pieces (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  area_id uuid references core.firm_areas (id) on delete set null,
  status text not null default 'ideia',
  origin text not null,
  title text not null,
  topic_key text,
  asked int not null default 0,
  asked_from date,
  asked_to date,
  examples jsonb not null default '[]'::jsonb,
  reading_id uuid references mkt.asked_topics (id) on delete set null,
  network text,
  format text,
  ratio text,
  planned_on date,
  planned_rule text,
  hook text,
  hook_type text,
  caption text,
  slides jsonb not null default '[]'::jsonb,
  written_at timestamptz,
  work text,
  work_at timestamptz,
  work_failed_at timestamptz,
  change_note text,
  change_by uuid references core.profiles (id) on delete set null,
  change_at timestamptz,
  shorten jsonb,
  shortened_at timestamptz,
  check_result jsonb,
  checked_at timestamptz,
  art_state text,
  art_asked_at timestamptz,
  art_rounds int not null default 0,
  art_version int,
  approved_by uuid references core.profiles (id) on delete set null,
  approved_at timestamptz,
  approved_hash text,
  approved_art_version int,
  published_link text,
  published_at timestamptz,
  published_by uuid references core.profiles (id) on delete set null,
  removed_by uuid references core.profiles (id) on delete set null,
  removed_at timestamptz,
  removed_from text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  constraint content_pieces_status check (status in ('ideia', 'em_fila', 'produzindo', 'em_validacao', 'aguardando',
    'publicado', 'fora')),
  constraint content_pieces_origin check (origin in ('atendimento', 'roteiro', 'pessoa')),
  constraint content_pieces_title check (char_length(title) between 3 and 140 and title !~ '[[:cntrl:]]'),
  constraint content_pieces_topic check (topic_key is null or topic_key ~ '^[a-z0-9-]{2,80}$'),
  constraint content_pieces_asked check (asked >= 0 and (asked_from is null or asked_to is null or asked_from <= asked_to)),
  constraint content_pieces_examples check (jsonb_typeof(examples) = 'array' and jsonb_array_length(examples) <= 5
    and octet_length(examples::text) <= 2000),
  constraint content_pieces_where check ((network is null or network in ('instagram', 'linkedin'))
    and (format is null or format in ('post', 'carrossel', 'story'))
    and (ratio is null or ratio in ('4:5', '1:1', '9:16'))
    and (network is distinct from 'linkedin' or format is distinct from 'story')
    and (planned_rule is null or planned_rule ~ '^[a-z]+-v[0-9]+$')),
  constraint content_pieces_texts check ((hook is null or char_length(hook) between 3 and 220)
    and (hook_type is null or char_length(hook_type) between 2 and 40)
    and (caption is null or char_length(caption) between 10 and 2200)
    and jsonb_typeof(slides) = 'array' and jsonb_array_length(slides) <= 10 and octet_length(slides::text) <= 16000),
  constraint content_pieces_work check ((work is null or work in ('write', 'rewrite', 'shorten'))
    and (work is null) = (work_at is null) and (work_failed_at is null or work is not null)),
  constraint content_pieces_change check (change_note is null or char_length(change_note) between 3 and 1000),
  constraint content_pieces_shorten check (shorten is null or (jsonb_typeof(shorten) = 'array'
    and octet_length(shorten::text) <= 4000)),
  constraint content_pieces_check check (check_result is null or (jsonb_typeof(check_result) = 'object'
    and octet_length(check_result::text) <= 16000)),
  constraint content_pieces_art check ((art_state is null or art_state in ('pedida', 'pronta', 'nao_coube', 'falhou',
    'sem_arte')) and art_rounds >= 0),
  constraint content_pieces_queued check (status in ('ideia', 'fora') or (network is not null and planned_on is not null)),
  constraint content_pieces_written check (status not in ('em_validacao', 'aguardando', 'publicado')
    or written_at is not null),
  constraint content_pieces_approved check ((status not in ('aguardando', 'publicado') or approved_at is not null)
    and ((approved_at is null) = (approved_hash is null))),
  constraint content_pieces_published check ((status = 'publicado') = (published_at is not null)
    and (published_link is null or (char_length(published_link) <= 500 and published_link ~ '^https://'))),
  constraint content_pieces_removed check ((status = 'fora') = (removed_at is not null))
);
-- One open piece per subject of an area: a subject asked again adds to its idea.
create unique index content_pieces_topic on mkt.content_pieces (org_id, area_id, topic_key)
  where topic_key is not null and status not in ('publicado', 'fora');
-- A day of the firm's week holds one piece.
create unique index content_pieces_day on mkt.content_pieces (org_id, planned_on)
  where planned_on is not null and status <> 'fora';
create index content_pieces_org on mkt.content_pieces (org_id, status, planned_on);
create index content_pieces_area on mkt.content_pieces (area_id) where area_id is not null;
create index content_pieces_reading on mkt.content_pieces (reading_id) where reading_id is not null;
-- What OneJur owes on the texts, and the written pieces that wait for their day to go to the lawyer (the nets).
create index content_pieces_work on mkt.content_pieces (work_at) where work is not null;
create index content_pieces_waiting on mkt.content_pieces (planned_on)
  where status = 'em_fila' and work is null and written_at is not null;
create index content_pieces_change_by on mkt.content_pieces (change_by);
create index content_pieces_approved_by on mkt.content_pieces (approved_by);
create index content_pieces_published_by on mkt.content_pieces (published_by);
create index content_pieces_removed_by on mkt.content_pieces (removed_by);

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('mkt.settings', 'marks', 'conteudo', 'org_id', null, null, null, false),
  ('mkt.asked_topics', 'marks', 'conteudo', 'org_id', null, null, null, true),
  ('mkt.content_pieces', 'marks', 'conteudo', 'org_id', null, null, null, true);
