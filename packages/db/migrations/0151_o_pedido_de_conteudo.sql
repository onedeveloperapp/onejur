-- 0151 · o_pedido_de_conteudo · onejur-f12 · 2026-12-17
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- A piece a person of the firm asks for in their own words (parity MK-082, MK-A08; docs/PLANO.md 9.6, item 6.8): what
-- the piece must say, the format chosen (a carousel, a post or a story; none: OneJur chooses by the subject, as it does
-- for the subjects the attendance asked), the network and the day. OneJur writes it as it writes every piece, in the
-- voice the firm approved, checked by the OAB's rule and measured against the art, and takes it to a lawyer; the reel
-- and the animated story wait for the video (MK-079, D36).
--   request       the words asked, on one line (the pauta's brief), only on a piece a person asked for;
--   requested_by  who asked, kept as the piece's author on its panel;
--   format_asked  the format the person chose, which every writing of the piece keeps; null when OneJur chooses.
alter table mkt.content_pieces add column request text;
alter table mkt.content_pieces add column requested_by uuid references core.profiles (id) on delete set null;
alter table mkt.content_pieces add column format_asked text;
alter table mkt.content_pieces add constraint content_pieces_request check (
  (request is null or (origin = 'pessoa' and char_length(request) between 10 and 1000 and request !~ '[[:cntrl:]]'
                       and request = btrim(request)))
  and (requested_by is null or request is not null)
  and (format_asked is null or (request is not null and format_asked in ('post', 'carrossel', 'story')
                                and (format_asked <> 'story' or network is distinct from 'linkedin'))));
create index content_pieces_requested_by on mkt.content_pieces (requested_by);
