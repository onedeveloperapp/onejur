-- 0137 · indisponibilidade-prorroga · onejur-simuladores · 2026-12-16
-- An outage of a court's electronic system whose act extends the terms ending on it ("prazos prorrogados": Lei
-- 11.419/2006, art. 10, § 2º; Resolução CNJ 185/2013, art. 11) is a partial day for the deadline rule (CPC, art. 224,
-- § 1º): a term neither starts nor ends on it and moves to the next business day, but a term crossing it counts it. The
-- calendars read on 2026-12-15 wrote 26 of them as suspended, which stops a term for the day and so gave a due day one
-- business day later than the court's. Each such row the operator never edited (updated_by null) moves to partial, and
-- the trigger counts again the deadlines that read it (private.calendar_day_recount). A fresh database takes them from
-- the seed, which says partial now.
update ref.calendar_days d
set kind = 'partial', updated_at = now()
from (values
  ('TJRJ', '2026-02-05', 'Indisponibilidade do DCP e do eJUD, prazos prorrogados (Ato Executivo 24/2026)'),
  ('TJRJ', '2026-03-27', 'Indisponibilidade do DCP e do eJUD, prazos prorrogados (Ato Executivo 73/2026)'),
  ('TJRJ', '2026-10-21', 'Indisponibilidade do eproc, prazos prorrogados (Ato Executivo 177/2026)'),
  ('TJRJ', '2026-10-29', 'Indisponibilidade do DCP e do eJUD, prazos prorrogados (Ato Executivo de 03/11/2026)'),
  ('TJBA', '2026-09-08', 'Prazos do PJe vencidos no dia prorrogados para 14/9 (Decretos Judiciários 1.372 e 1.819/2026)'),
  ('TJBA', '2026-09-09', 'Prazos do PJe vencidos no dia prorrogados para 14/9 (Decretos Judiciários 1.372 e 1.819/2026)'),
  ('TJBA', '2026-09-10', 'Prazos do PJe vencidos no dia prorrogados para 14/9 (Decretos Judiciários 1.372 e 1.819/2026)'),
  ('TJBA', '2026-09-11', 'Prazos do PJe vencidos no dia prorrogados para 14/9 (Decretos Judiciários 1.372 e 1.819/2026)'),
  ('TJPR', '2026-09-01', 'Projudi indisponível das 20h10 às 22h50, prazos prorrogados (Resolução CNJ 185/2013)'),
  ('TJES', '2026-07-08', 'PJe indisponível: prazos vencidos no dia prorrogados (Ato Normativo 124/2026)'),
  ('TJES', '2026-07-31', 'Falha de login e assinatura no PJe: prazos vencidos no dia prorrogados (Ato Normativo 130/2026)'),
  ('TJSE', '2026-05-19', 'Portal do Advogado instável: prazos vencidos no dia prorrogados (Portaria Normativa 60/2026)'),
  ('TJSE', '2026-06-17', 'Portal do Advogado instável: prazos vencidos no dia prorrogados (Portaria Normativa 53/2026)'),
  ('TJSE', '2026-06-18', 'Portal do Advogado instável: prazos vencidos no dia prorrogados (Portaria Normativa 53/2026)'),
  ('TJSE', '2026-10-21', 'Portal e eproc indisponíveis: prazos vencidos no dia prorrogados (Portaria Normativa 92/2026)'),
  ('TJSE', '2026-11-12', 'SCPV indisponível: prazos vencidos no dia prorrogados só no SCPV (Portaria Normativa 96/2026)'),
  ('TJSE', '2026-11-13', 'SCPV indisponível: prazos vencidos no dia prorrogados só no SCPV (Portaria Normativa 96/2026)'),
  ('TJRR', '2026-06-01', 'Prazos prorrogados por indisponibilidade de sistema (Portaria 584/2026)'),
  ('TJRR', '2026-06-08', 'Prazos prorrogados por indisponibilidade de sistema (Portaria 584/2026)'),
  ('TJRR', '2026-07-20', 'Prazos prorrogados (Portaria 766/2026)'),
  ('TJRR', '2026-07-21', 'Prazos prorrogados (Portaria 766/2026)'),
  ('TJRR', '2026-07-22', 'Prazos prorrogados (Portaria 766/2026)'),
  ('TJRR', '2026-07-23', 'Prazos prorrogados (Portaria 766/2026)'),
  ('TJRR', '2026-10-27', 'Prazos do Projudi vencidos neste dia prorrogados por falha técnica (Portaria 1126/2026)'),
  ('TJMA', '2026-02-04', 'Indisponibilidade do PJe 1º grau, 5h55 às 9h42 (Relatório DSJ 1/2026): prazos que vencem no dia prorrogados'),
  ('TJMA', '2026-04-28', 'Indisponibilidade do PJe 1º grau, painel do advogado, 10h15 às 18h45 (Relatório DSJ 3/2026)')
) as v (court, day, label)
where d.court = v.court and d.day = v.day::date and d.label = v.label and d.kind = 'suspended' and d.updated_by is null;
