-- The Segments (docs/PLANO.md F12; MK-029 to MK-031): the actions of the trail, and the limits of the export: at most
-- export_most people in one spreadsheet, and exports_daily spreadsheets a day of Brasília for each person.
insert into ref.audit_actions (action, actor_types, description) values
  ('mkt.segment_created', array['person'], 'Criou um segmento de marketing.'),
  ('mkt.segment_changed', array['person'], 'Mudou o nome ou os filtros de um segmento de marketing.'),
  ('mkt.segment_archived', array['person'], 'Arquivou um segmento de marketing, com o motivo.'),
  ('mkt.segment_restored', array['person'], 'Trouxe de volta um segmento de marketing arquivado.'),
  ('mkt.segment_exported', array['person'], 'Exportou um segmento de marketing numa planilha.'),
  ('core.firm_term_accepted', array['person'], 'Aceitou pelo escritório um termo que o obriga como um todo.')
on conflict (action) do update set actor_types = excluded.actor_types, description = excluded.description;

insert into ref.settings (key, value) values
  ('segments', '{"export_most": 20000, "exports_daily": 20}'::jsonb)
on conflict (key) do nothing;
