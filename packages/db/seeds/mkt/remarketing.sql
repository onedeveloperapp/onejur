-- The Remarketing (docs/PLANO.md F12; MK-014 to MK-020): the actions of the trail; what OneJur does on its own (a
-- message of remarketing that went, family atendimento, counted apart for a test firm); and the platform's proposal for
-- OneJur's own stages: hours, the hours with no answer before each message (counted from the firm's last message),
-- lose_hours, the hours after the last before the card is lost (null: kept), and lose_reason, the platform's reason it
-- is lost with.
insert into ref.audit_actions (action, actor_types, description) values
  ('mkt.remarketing_rule_saved', array['person'], 'Mudou, ligou ou desligou o remarketing de uma etapa do Funil.'),
  ('mkt.remarketing_stopped', array['person'], 'Parou o remarketing de um cartão do Funil.'),
  ('mkt.remarketing_restarted', array['person'], 'Recomeçou o remarketing de um cartão do Funil.'),
  ('mkt.remarketing_undone', array['person'], 'Desfez a perda de um cartão que o remarketing deu por perdido.')
on conflict (action) do update set actor_types = excluded.actor_types, description = excluded.description;

insert into ref.work_kinds (kind, minutes, description, family, position, decision) values
  ('mkt.remarketing_sent', 2, 'Escreveu e enviou uma mensagem de remarketing a quem parou de responder.', 'atendimento',
    96, null)
on conflict (kind) do update set minutes = excluded.minutes, description = excluded.description,
  family = excluded.family, position = excluded.position, decision = excluded.decision;

insert into ref.settings (key, value) values
  ('remarketing', '{"hours": [3, 20], "lose_hours": 72, "lose_reason": "Sem resposta"}'::jsonb)
on conflict (key) do nothing;
