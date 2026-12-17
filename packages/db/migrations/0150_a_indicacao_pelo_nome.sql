-- 0150 · a_indicacao_pelo_nome · onejur-f12 · 2026-12-17
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The referral by name (docs/PLANO.md F12; parity MK-033, AT-035, CA-014): who writes to the firm saying who referred
-- them. OneJur's reading of the subject (atendimento.assunto, its fourth version) also reads the name the person gives,
-- and the turn keeps it on the conversation's flow, the first said, with when; the Funil's card of that subject opens
-- with the origin referral and that name as its detail, by the precedence of MK-A13 (a client who came back, an
-- agency, an ad and the firm's site come first), and the case the card becomes comes by that channel. The name is of
-- someone the person named, never theirs: erasing the person takes it from the flow and from their cards, and the
-- instant stays.
alter table msg.conversation_flow add column referred_by text;
alter table msg.conversation_flow add column referred_at timestamptz;
alter table msg.conversation_flow add constraint flow_referred check (
  (referred_by is null or referred_at is not null)
  and (referred_by is null or (referred_by = btrim(referred_by) and char_length(referred_by) between 2 and 120
                               and referred_by !~ '[[:cntrl:]]' and referred_by ~ '[[:alpha:]]')));
