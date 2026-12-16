-- 0140 · remarketing · onejur-f12 · 2026-12-16
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The Remarketing (docs/PLANO.md F12, "as Retomadas", named Remarketing by the owner on 2026-12-16; parity MK-014 to
-- MK-020; the canvas "Retomadas, antes e depois" agreed on 2026-12-05; ONE's 0353, 0356, 0357 and 0358, rewritten as
-- a rule and commands). When a person stops answering, OneJur writes again by the stage of their card in the Funil, up
-- to three times, each after a while with no answer since the firm's last message, and with no answer to the last,
-- the card is lost with the stage's reason after a while, or kept. The rule remarketing-v1 (packages/rules) says where
-- a card stands, from the conversation and what happened in each silence; the worker stores what it said on the card
-- and wakes at the instant it changes by itself (mkt.followup_send, mkt.followup_settle).
--
--   mkt.funnel_stages   takes a stage's rule where the firm changed it: on or off, the minutes before each message
--                       (one to three, an hour to 30 days each), and what follows the last (lost after an hour to 90
--                       days with one of the firm's reasons, or nothing). With none saved, OneJur's stages of an area
--                       with a script follow the platform's proposal (ref.settings remarketing: two messages, in 3 h
--                       and 20 h, and lost as "Sem resposta" 72 h after the last), the firm's own are off, and "Com uma
--                       pessoa" never has any: OneJur never writes where a person of the firm holds the conversation.
--   mkt.funnel_cards    takes where its remarketing stands as the rule last said (rule 11): the state, how many went in
--                       this silence of how many, the instant of the next and the one it is lost at, the rule's version,
--                       and followup_due_at, the instant something it reads changed until the worker looked again (its
--                       reconciler finds the ones whose job was lost).
--
-- What happened in each silence is never a table of its own: a message sent is its row of ops.outbound_notices (kind
-- mkt.remarketing, keyed by the card, the silence and the step, so each goes once) and its message in the conversation;
-- the card lost for the silence, the loss a person undid, the messages a person stopped or started again, and the card
-- that came back when the person answered are lines of the card's timeline (ops.entity_events). Past the 24 hours of
-- WhatsApp nothing goes, as no other word of OneJur's that is not a process notice does (D55): a message by the firm's
-- approved template waits for that path. Nothing old is followed: no card has a state until the worker reads it, after
-- the next event of its conversation.
alter table mkt.funnel_stages
  add column followup_enabled boolean,
  add column followup_steps integer[],
  add column followup_lose_after integer,
  add column followup_lose_reason text,
  add column followup_by uuid references core.profiles (id) on delete set null,
  add column followup_at timestamptz;

alter table mkt.funnel_stages add constraint funnel_stages_followup check (
  (followup_enabled is null) = (followup_steps is null)
  and (followup_enabled is null) = (followup_at is null)
  and (followup_steps is null or (
    cardinality(followup_steps) <= 3 and (not followup_enabled or cardinality(followup_steps) >= 1)
    and array_position(followup_steps, null) is null
    and 60 <= all (followup_steps) and 43200 >= all (followup_steps)))
  and (followup_lose_after is null) = (followup_lose_reason is null)
  and (followup_lose_after is null or (followup_enabled is not null and followup_lose_after between 60 and 129600))
  and (followup_lose_reason is null
       or (followup_lose_reason = btrim(followup_lose_reason) and char_length(followup_lose_reason) between 2 and 120
           and followup_lose_reason !~ '[[:cntrl:]]'))
  and (key is distinct from 'com_pessoa' or followup_enabled is null));

alter table mkt.funnel_cards
  add column followup_state text,
  add column followup_step smallint not null default 0,
  add column followup_total smallint not null default 0,
  add column followup_next_at timestamptz,
  add column followup_lose_at timestamptz,
  add column followup_by_template boolean not null default false,
  add column followup_reason text,
  add column followup_version text,
  add column followup_due_at timestamptz;

alter table mkt.funnel_cards add constraint funnel_cards_followup check (
  (followup_state is null or followup_state in ('off', 'team', 'stopped', 'not_silent', 'opted_out', 'meeting',
                                                 'approval', 'number', 'waiting', 'ending', 'done', 'kept', 'lost',
                                                 'ended'))
  and followup_step between 0 and 3 and followup_total between 0 and 3
  and (followup_next_at is null or followup_state = 'waiting')
  and (followup_lose_at is null or followup_state = 'ending')
  and (followup_state is null) = (followup_version is null)
  and (followup_version is null or followup_version ~ '^[a-z]+-v[0-9]+$')
  and (followup_reason is null or char_length(followup_reason) between 2 and 120));

-- The instants the worker wakes at, and what changed since it last looked: each a partial index the tick probes.
create index funnel_cards_followup_next on mkt.funnel_cards (followup_next_at) where followup_state = 'waiting';
create index funnel_cards_followup_lose on mkt.funnel_cards (followup_lose_at) where followup_state = 'ending';
create index funnel_cards_followup_due on mkt.funnel_cards (followup_due_at) where followup_due_at is not null;
-- The cards OneJur lost for a silence, which come back when the person answers.
create index funnel_cards_followup_lost on mkt.funnel_cards (conversation_id) where followup_state = 'lost';
-- What the Remarketing page counts in a month: the messages sent.
create index outbound_notices_remarketing on ops.outbound_notices (org_id, reserved_at)
  where kind = 'mkt.remarketing';
