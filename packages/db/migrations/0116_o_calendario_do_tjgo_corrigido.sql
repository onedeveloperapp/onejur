-- 0116 · o calendario do tjgo corrigido · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).



-- The TJGO's forensic calendar of 2026, corrected by what the court decreed after the list it was seeded from (parity
-- TB-006, TB-A05; the owner of ONE, 2026-10-15: configuration is data): the Dia do Servidor Público moved from Wednesday
-- 2026-10-28 to Friday 2026-10-30 (Decreto Judiciário nº 5.123/2026), the eve of the Dia da Justiça was a ponto
-- facultativo with the deadlines moved to the next business day (Decreto nº 5.998/2026), and the Dia do Evangélico
-- suspended the business and the deadlines in four comarcas (Decreto Judiciário nº 2.014/2026 for Luziânia). Read in
-- the news of the courts of Goiás (Rota Jurídica) on 2026-12-14: the operator confirms them against the court's own
-- publication in /admin/calendario. A deadline counted over these days is counted again by its own net. A database
-- made from nothing has no courts yet here: its seed already writes the days corrected.
delete from ref.calendar_days where court = 'TJGO' and day = '2026-10-28' and label = 'Dia do Servidor Público';
insert into ref.calendar_days (court, day, kind, label, systems, comarcas, proceeding_kinds, source_url)
select v.court, v.day::date, v.kind, v.label, v.systems, v.comarcas, v.proceeding_kinds, v.source_url
from (values
  ('TJGO', '2026-10-30', 'closed', 'Dia do Servidor Público (transferido, Decreto Judiciário 5.123/2026)', '{}'::text[],
    '{}'::text[], '{}'::text[], 'https://www.rotajuridica.com.br/?p=179933'),
  ('TJGO', '2026-11-30', 'closed', 'Dia do Evangélico', '{}'::text[],
    array['Águas Lindas de Goiás', 'Cocalzinho de Goiás', 'Luziânia', 'Planaltina']::text[], '{}'::text[],
    'https://www.rotajuridica.com.br/dia-do-evangelico-altera-expediente-em-varias-comarcas-de-goias-nesta-segunda-feira-30/'),
  ('TJGO', '2026-12-07', 'closed', 'Ponto facultativo (véspera do Dia da Justiça, Decreto 5.998/2026)', '{}'::text[],
    '{}'::text[], '{}'::text[],
    'https://www.rotajuridica.com.br/todas-as-esferas-do-judiciario-em-goias-terao-ponto-facultativo-na-segunda-feira-vespera-do-feriado-pelo-dia-da-justica/')
) as v (court, day, kind, label, systems, comarcas, proceeding_kinds, source_url)
where exists (select 1 from ref.courts c where c.acronym = 'TJGO')
on conflict do nothing;
