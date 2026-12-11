-- The closed vocabulary of the platform's usage events (parity OP-035): what OneJur counts of what happens in it, and
-- nothing of anyone. Each phase adds its events beside the commands that write them.
insert into ref.usage_event_kinds (kind, description) values
  ('conta.criada', 'Uma conta de pessoa foi criada.'),
  ('escritorio.criado', 'Um escritório foi fundado.'),
  ('convite.aceito', 'Uma pessoa aceitou o convite para entrar num escritório.'),
  ('checkout.iniciado', 'Um escritório começou a assinar.'),
  ('checkout.abandonado', 'Uma assinatura começada não foi concluída.'),
  ('assinatura.ativa', 'Uma assinatura ficou ativa com o primeiro pagamento.'),
  ('assinatura.cancelada', 'Um escritório pediu para cancelar a assinatura.'),
  ('assinatura.encerrada', 'Uma assinatura terminou.')
on conflict (kind) do update set description = excluded.description;
