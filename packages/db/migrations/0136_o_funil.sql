-- 0136 · o funil · onejur-f12 · 2026-12-16
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The Funil (docs/PLANO.md F12; parity MK-001 to MK-013, MK-032, MK-A12, MK-A26; ONE's 0336, 0337, 0338, 0385 and
-- 0396, rewritten as commands and a rule). Each area of the firm has a board, and each conversation about an area
-- has a card on it, one open per conversation and area: who comes back with a new subject after a card ended opens
-- another. A card stands at a stage, or ended as "Caso aberto" (the case opened) or "Perdido" (with the reason). The
-- passenger module's board comes with the module (F13, by its registry), so no area of a module gets stages here.
--
--   mkt.funnel_stages        the stages of an area. An area with a published script has OneJur's four (Novo contato,
--                            Triagem, Com uma pessoa, Proposta), keyed, through which OneJur moves its cards by what
--                            the conversation records (the rule funil-v1). An area with no script has Novo contato
--                            and three stages OneJur proposes, the firm's to change. The firm adds its own, each with
--                            the line of when a card enters it, which OneJur reads in the conversation (task
--                            atendimento.funil). A stage taken out keeps its row: the cards that stood there name it.
--   mkt.funnel_loss_reasons  the firm's own reasons a card is lost, beside the platform's five.
--   mkt.funnel_cards         the card, with what is stored when it changes (rule 11): where it stands, the furthest
--                            stage it reached (which the month's funnel counts), the stage OneJur's record last placed
--                            it at, a stage a person took it back from, the suggestion that waits, the last move and
--                            who made it (undone in one click when OneJur read it), when a person of the team first
--                            wrote while it was open ("O OneJur atendeu sozinho" counts the others), its value and its
--                            origin. It keeps no copy of the person's name nor of what they wrote but the excerpt of a
--                            move, which the erasure of the person takes (MK-A12). Its timeline is ops.entity_events
--                            (entity funnel_card), never a table of its own.
--   msg.conversation_flow    takes what the funnel follows: the area of the conversation's subject as OneJur's turn read
--                            it and when (subject_area_id, subject_at), how the subject's triage ended (subject_end:
--                            the firm declined it, the person said "Agora não", or a person of the team was called),
--                            and funnel_due_at, the instant something the funnel reads changed, until the worker
--                            followed it (mkt.funnel_follow; its reconciler finds the ones whose job was lost).
--
-- Nothing old is followed: the conversations that exist have no subject read yet, so a card opens only at the next
-- turn of OneJur (MK-009, MK-A26), and no retomada ever goes to a conversation of before.
create schema if not exists mkt;

create table mkt.funnel_stages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  area_id uuid not null references core.firm_areas (id) on delete cascade,
  -- OneJur's own stage, which OneJur moves cards into by what it records; null for the firm's.
  key text,
  name text not null,
  -- The firm's: when a card enters it, which OneJur reads in the conversation.
  rule text,
  position double precision not null,
  -- OneJur proposed it for an area with no script, and nobody saved the area's stages yet.
  proposed boolean not null default false,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  unique (id, org_id),
  constraint funnel_stages_key check (key is null or key in ('novo_contato', 'triagem', 'com_pessoa', 'proposta')),
  constraint funnel_stages_name check (name = btrim(name) and char_length(name) between 2 and 40 and name !~ '[[:cntrl:]]'),
  constraint funnel_stages_rule check (rule is null
    or (rule = btrim(rule) and char_length(rule) between 8 and 300 and rule !~ '[[:cntrl:]]')),
  constraint funnel_stages_firm check (key is not null or rule is not null)
);
create unique index funnel_stages_key on mkt.funnel_stages (area_id, key) where key is not null and removed_at is null;
create index funnel_stages_area on mkt.funnel_stages (area_id, position) where removed_at is null;
create index funnel_stages_org on mkt.funnel_stages (org_id);
create index funnel_stages_created_by on mkt.funnel_stages (created_by);

create table mkt.funnel_loss_reasons (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  name text not null,
  position int not null default 0,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  unique (id, org_id),
  constraint funnel_loss_reasons_name check (name = btrim(name) and char_length(name) between 2 and 60
    and name !~ '[[:cntrl:]]'),
  constraint funnel_loss_reasons_position check (position between 0 and 40)
);
create unique index funnel_loss_reasons_name on mkt.funnel_loss_reasons (org_id, lower(name)) where removed_at is null;
create index funnel_loss_reasons_created_by on mkt.funnel_loss_reasons (created_by);

create table mkt.funnel_cards (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  area_id uuid not null references core.firm_areas (id) on delete cascade,
  conversation_id uuid,
  person_id uuid,
  -- What the card is about, never who: the kind of case of the area's script the triage read.
  case_type text,
  -- When the subject began: what came before it is not this card's.
  opened_at timestamptz not null,
  stage_id uuid not null,
  furthest_stage_id uuid not null,
  -- The stage OneJur's record last placed it at, by the rule's version: OneJur moves again only when that changes.
  rule_stage_id uuid,
  rule_version text not null,
  -- A stage a person took the card back from after OneJur read it there: OneJur does not read it there again.
  refused_stage_id uuid,
  outcome text,
  case_id uuid,
  lost_reason text,
  lost_reason_id uuid,
  value_cents bigint,
  value_by text,
  value_of text,
  origin text not null,
  origin_detail text,
  -- When a person of the team first wrote in the conversation while the card was open.
  person_wrote_at timestamptz,
  -- A person moved it: from then on OneJur leaves it with them (only a case opened still ends it).
  held_by_person boolean not null default false,
  suggested_stage_id uuid,
  suggested_excerpt text,
  suggested_at timestamptz,
  qualified_at timestamptz,
  stage_at timestamptz not null default now(),
  -- The last move: when, by whom (null: OneJur), how, from where, the excerpt OneJur read, its line in what OneJur did,
  -- and the furthest stage before it, which an undo gives back.
  moved_at timestamptz,
  moved_by uuid references core.profiles (id) on delete set null,
  moved_how text,
  moved_from uuid,
  moved_excerpt text,
  moved_work bigint,
  furthest_before uuid,
  -- The newest message OneJur read the conversation up to for the firm's own stages.
  read_until timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  foreign key (conversation_id, org_id) references msg.conversations (id, org_id) on delete set null (conversation_id),
  foreign key (person_id, org_id) references core.people (id, org_id) on delete set null (person_id),
  foreign key (stage_id, org_id) references mkt.funnel_stages (id, org_id),
  foreign key (furthest_stage_id, org_id) references mkt.funnel_stages (id, org_id),
  foreign key (rule_stage_id, org_id) references mkt.funnel_stages (id, org_id),
  foreign key (refused_stage_id, org_id) references mkt.funnel_stages (id, org_id),
  foreign key (suggested_stage_id, org_id) references mkt.funnel_stages (id, org_id),
  foreign key (moved_from, org_id) references mkt.funnel_stages (id, org_id),
  foreign key (furthest_before, org_id) references mkt.funnel_stages (id, org_id),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete set null (case_id),
  foreign key (lost_reason_id, org_id) references mkt.funnel_loss_reasons (id, org_id) on delete set null (lost_reason_id),
  constraint funnel_cards_case_type check (case_type is null
    or (char_length(btrim(case_type)) between 1 and 80 and case_type !~ '[[:cntrl:]]')),
  constraint funnel_cards_rule check (rule_version ~ '^[a-z]+-v[0-9]+$'),
  constraint funnel_cards_outcome check (outcome is null or outcome in ('won', 'lost')),
  constraint funnel_cards_closed check ((outcome is null) = (closed_at is null)),
  constraint funnel_cards_lost check ((outcome = 'lost') = (lost_reason is not null)
    and (lost_reason is null or (char_length(lost_reason) between 2 and 120 and lost_reason !~ '[[:cntrl:]]'))
    and (lost_reason_id is null or outcome = 'lost')),
  -- The value proposed: the firm's expected fees, typed by a person in an area; the module's is OneJur's (F13).
  constraint funnel_cards_value check ((value_cents is null) = (value_by is null)
    and (value_cents is null) = (value_of is null)
    and (value_cents is null or value_cents between 0 and 100000000000)
    and (value_by is null or value_by in ('one', 'person')) and (value_of is null or value_of in ('fees', 'claim'))),
  -- One channel for the card, the case and the person (MK-A13), in this order of precedence: a client who came back,
  -- an agency, an ad, the firm's site, a referral by name, the direct search.
  constraint funnel_cards_origin check (
    origin in ('returning_client', 'agency', 'ads', 'site', 'referral', 'organic', 'other')
    and (origin_detail is null or (char_length(origin_detail) between 1 and 120 and origin_detail !~ '[[:cntrl:]]'))),
  constraint funnel_cards_suggestion check ((suggested_stage_id is null) = (suggested_at is null)
    and (suggested_excerpt is null or (suggested_stage_id is not null and char_length(suggested_excerpt) <= 400))),
  constraint funnel_cards_moved check ((moved_at is null) = (moved_how is null)
    and (moved_how is null
         or moved_how in ('record', 'reading', 'suggestion', 'person', 'reopen', 'undo', 'stage_removed'))
    and (moved_excerpt is null or (moved_how in ('reading', 'suggestion') and char_length(moved_excerpt) <= 400))
    and (moved_work is null or moved_how in ('record', 'reading')))
);
-- One open card per conversation and area.
create unique index funnel_cards_open on mkt.funnel_cards (area_id, conversation_id)
  where outcome is null and conversation_id is not null;
create index funnel_cards_board on mkt.funnel_cards (org_id, area_id, stage_id) where outcome is null;
create index funnel_cards_month on mkt.funnel_cards (org_id, area_id, created_at);
create index funnel_cards_closed on mkt.funnel_cards (org_id, area_id, closed_at) where closed_at is not null;
create index funnel_cards_area on mkt.funnel_cards (area_id);
create index funnel_cards_conversation on mkt.funnel_cards (conversation_id, org_id) where conversation_id is not null;
create index funnel_cards_person on mkt.funnel_cards (person_id, org_id) where person_id is not null;
create index funnel_cards_stage on mkt.funnel_cards (stage_id, org_id);
create index funnel_cards_furthest on mkt.funnel_cards (furthest_stage_id, org_id);
create index funnel_cards_rule_stage on mkt.funnel_cards (rule_stage_id, org_id) where rule_stage_id is not null;
create index funnel_cards_refused on mkt.funnel_cards (refused_stage_id, org_id) where refused_stage_id is not null;
create index funnel_cards_suggested on mkt.funnel_cards (suggested_stage_id, org_id) where suggested_stage_id is not null;
create index funnel_cards_moved_from on mkt.funnel_cards (moved_from, org_id) where moved_from is not null;
create index funnel_cards_furthest_before on mkt.funnel_cards (furthest_before, org_id) where furthest_before is not null;
create index funnel_cards_case on mkt.funnel_cards (case_id, org_id) where case_id is not null;
create index funnel_cards_lost_reason on mkt.funnel_cards (lost_reason_id, org_id) where lost_reason_id is not null;
create index funnel_cards_moved_by on mkt.funnel_cards (moved_by);

-- What the funnel follows of a conversation, written by OneJur's turn (worker.turn_apply).
alter table msg.conversation_flow add column subject_area_id uuid references core.firm_areas (id) on delete set null;
alter table msg.conversation_flow add column subject_at timestamptz;
alter table msg.conversation_flow add column subject_end text;
alter table msg.conversation_flow add column subject_end_at timestamptz;
alter table msg.conversation_flow add column funnel_due_at timestamptz;
-- An area is archived (removed_at), never deleted alone: it goes only with its firm (admin.delete_account), and then its
-- foreign key sets the subject's area to null an instant before the flow goes with its conversation. So the check takes
-- a moment whose area is gone, read as no subject (every reader keys on the area), instead of refusing the firm's end.
alter table msg.conversation_flow add constraint flow_subject check ((subject_area_id is null or subject_at is not null)
  and (subject_end is null or (subject_at is not null and subject_end in ('declined', 'not_now', 'team')))
  and ((subject_end is null) = (subject_end_at is null)));
create index flow_subject_area on msg.conversation_flow (subject_area_id) where subject_area_id is not null;
create index flow_funnel_due on msg.conversation_flow (funnel_due_at) where funnel_due_at is not null;

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('mkt.funnel_stages', 'marks', 'funil', 'org_id', null, null, null, false),
  ('mkt.funnel_loss_reasons', 'marks', 'funil', 'org_id', null, null, null, false),
  ('mkt.funnel_cards', 'marks', 'funil', 'org_id', null, null, null, true);

-- The stages of the areas that exist, as private.funnel_stages_ensure gives them from now on (the command that saves
-- an area or publishes its script calls it): an area with a published script, OneJur's four; any other area of the
-- firm's own, Novo contato and the three OneJur proposes. An area of a module gets none (F13).
insert into mkt.funnel_stages (org_id, area_id, key, name, rule, position, proposed)
select a.org_id, a.id, s.key, s.name, null, s.position, false
from core.firm_areas a
cross join (values ('novo_contato', 'Novo contato', 10), ('triagem', 'Triagem', 20),
                   ('com_pessoa', 'Com uma pessoa', 30), ('proposta', 'Proposta', 40)) s (key, name, position)
where a.removed_at is null
  and not exists (select 1 from ref.law_areas l where l.key = a.law_area and l.module_key is not null)
  and exists (select 1 from core.area_scripts x where x.area_id = a.id and x.status = 'published');

insert into mkt.funnel_stages (org_id, area_id, key, name, rule, position, proposed)
select a.org_id, a.id, s.key, s.name, s.rule, s.position, s.key is null
from core.firm_areas a
cross join (values ('novo_contato', 'Novo contato', null, 10),
                   (null, 'Qualificação', 'O assunto é da área e a pessoa contou o que aconteceu.', 20),
                   (null, 'Reunião marcada', 'A pessoa marcou dia e hora para falar com um advogado.', 30),
                   (null, 'Proposta enviada', 'O escritório mandou a proposta de honorários.', 40)) s (key, name, rule, position)
where a.removed_at is null
  and not exists (select 1 from ref.law_areas l where l.key = a.law_area and l.module_key is not null)
  and not exists (select 1 from core.area_scripts x where x.area_id = a.id and x.status = 'published');
