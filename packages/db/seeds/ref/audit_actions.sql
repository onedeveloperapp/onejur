-- The actions of the trail the platform records (ref.audit_actions): who may do each one is the list of actors.
insert into ref.audit_actions (action, actor_types, description) values
  ('docs.file_reserved', array['person', 'system'], 'Reservou o envio de um arquivo.'),
  ('docs.file_stored', array['system'], 'Mediu um arquivo e o guardou.'),
  ('docs.file_rejected', array['system'], 'Mediu um arquivo e o recusou.'),
  ('docs.file_expired', array['system'], 'Encerrou a reserva de um arquivo que não chegou.'),
  ('docs.file_taken_back', array['system'], 'Devolveu um arquivo que nada usou.')
on conflict (action) do update set actor_types = excluded.actor_types, description = excluded.description;
