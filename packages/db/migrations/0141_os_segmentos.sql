-- 0141 · os segmentos · onejur-f12 · 2026-12-16
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The Segments (docs/PLANO.md F12; parity MK-029 to MK-031): a named set of filters over the firm's people, for the
-- firm's own marketing tools, made by who decides for the firm or by the controladoria. OneJur never sends a campaign
-- from one. Who is in a segment is never stored: it is read from the people and their cases each time, by one rule
-- (private.segment_people), which never takes a minor, someone who said they do not want the firm's marketing,
-- someone whose data was erased, nor a test case.
--
--   filters  the area first (an area's id, or none for every area), then each optional key: case_types (the keys of
--            the area's script, in a firm's own area), origins (the one channel of the Funil), age_min and age_max (18
--            to 120), outcomes (what a lawsuit came to), active (with a case going, or with none), cities, ufs and
--            professions (as the people's records write them). A module's own filters come with the module (F13).
create table mkt.segments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  name text not null,
  filters jsonb not null default '{}'::jsonb,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  archived_by uuid references core.profiles (id) on delete set null,
  archived_reason text,
  unique (id, org_id),
  constraint segments_name check (name = btrim(name) and char_length(name) between 3 and 80 and name !~ '[[:cntrl:]]'),
  constraint segments_filters check (jsonb_typeof(filters) = 'object' and octet_length(filters::text) <= 8000),
  constraint segments_archived check ((archived_at is null) = (archived_reason is null)
    and (archived_reason is null
         or (archived_reason = btrim(archived_reason) and char_length(archived_reason) between 3 and 300
             and archived_reason !~ '[[:cntrl:]]')))
);
-- Two segments in use never share a name in a firm.
create unique index segments_name_once on mkt.segments (org_id, lower(name)) where archived_at is null;
create index segments_org on mkt.segments (org_id, archived_at);
create index segments_created_by on mkt.segments (created_by);
create index segments_updated_by on mkt.segments (updated_by);
create index segments_archived_by on mkt.segments (archived_by);

-- The firm's word on a legal text that binds the firm as a whole (MK-030: the marketing term, in which the firm takes
-- on, as the data's controller, the use of its people's data in marketing): which version of the text it accepted
-- (frozen in core.consent_terms), who accepted it for the firm and when. A new version of the text is accepted again.
-- It stays with the firm when the person who accepted leaves.
create table core.firm_term_acceptances (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  term_id uuid not null references core.consent_terms (id),
  accepted_by uuid references core.profiles (id) on delete set null,
  accepted_at timestamptz not null default now(),
  unique (org_id, term_id)
);
create index firm_term_acceptances_term on core.firm_term_acceptances (term_id);
create index firm_term_acceptances_accepted_by on core.firm_term_acceptances (accepted_by);

-- The people of a firm a segment may take: whose data was not erased and who did not say no to its marketing.
create index people_marketing on core.people (org_id) where erased_at is null and marketing_off_at is null;

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('mkt.segments', 'exempt', null, null,
   'The segments are read when their page opens; who is in one is read from the people each time.', false),
  ('core.firm_term_acceptances', 'exempt', null, null,
   'The firm''s word on a legal text is read when the page that asks for it opens.', false);
