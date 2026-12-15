-- The firm's numbers, the control of its cases, the closing goals and the weekly summary (docs/PLANO.md F11; TR-051,
-- TR-052, TR-054 to TR-056, TR-080): the actions of the trail and the limits of days of each step of a case's way,
-- past which the control says a case stagnated (the rule estoque-v1 reads them; its own proposal while nobody changed
-- them, rule 4).
insert into ref.audit_actions (action, actor_types, description) values
  ('work.closing_goal_saved', array['person'], 'Criou ou mudou uma meta de fechamento do escritório.'),
  ('work.closing_goal_archived', array['person'], 'Arquivou uma meta de fechamento, com o motivo.'),
  ('work.closing_goal_restored', array['person'], 'Trouxe de volta uma meta de fechamento arquivada.'),
  ('core.weekly_digest_set', array['person'], 'Ligou ou parou o próprio resumo semanal nas configurações.'),
  ('core.weekly_digest_stopped', array['person', 'system'], 'Parou o próprio resumo semanal pelo link do e-mail.')
on conflict (action) do update set actor_types = excluded.actor_types, description = excluded.description;

-- controladoria: the days a case may stay at each step of its way before the control says it stagnated (estoque-v1).
insert into ref.settings (key, value) values
  ('controladoria', '{"stagnant_days": {"intake": 7, "documents": 15, "signature": 15, "drafting": 15, "filing": 15,
    "hearing": 120, "judgment": 120, "payment": 90}}'::jsonb)
on conflict (key) do nothing;
