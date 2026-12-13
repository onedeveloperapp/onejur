-- 0081 · a origem pelo anuncio · onejur · 2026-12-13
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The ad a conversation came from (parity AT-016): what Meta's "click to WhatsApp" referral says of the ad or post
-- (its kind, id, address, title and click id; nothing of the person), kept on the conversation with when, the latest
-- one; a case OneJur opens from that conversation has the origin ads.
alter table msg.conversations add column ad_referral jsonb;
alter table msg.conversations add column ad_at timestamptz;
alter table msg.conversations add constraint conversations_ad check (
  (ad_referral is null) = (ad_at is null) and (ad_referral is null or jsonb_typeof(ad_referral) = 'object'));

alter table cases.cases drop constraint cases_origin;
alter table cases.cases add constraint cases_origin check (
  origin in ('hand', 'conversation', 'ads', 'import', 'djen', 'passenger', 'agency'));
