-- 0145 · sem_levar_ao_advogado_agora · onejur-f12 · 2026-12-16
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The Artes (parity MK-047): "Levar ao advogado agora" became "Pedir a arte agora" (api.content_art_ask), so the
-- function it called goes, its file listed in packages/db/removidos.txt.
drop function if exists api.content_piece_validate_now(uuid);
