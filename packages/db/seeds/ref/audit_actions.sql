-- The actions of the trail the platform records (ref.audit_actions): who may do each one is the list of actors.
insert into ref.audit_actions (action, actor_types, description) values
  ('core.founding_invited', array['operator'], 'Convidou um endereço para fundar um escritório.'),
  ('core.founding_revoked', array['operator'], 'Cancelou um convite para fundar um escritório.'),
  ('core.firm_founded', array['person'], 'Fundou o escritório a partir do convite do operador.'),
  ('core.invitation_sent', array['person'], 'Convidou um endereço para o escritório.'),
  ('core.invitation_revoked', array['person'], 'Cancelou um convite do escritório.'),
  ('core.invitation_accepted', array['person'], 'Aceitou o convite e entrou no escritório.'),
  ('core.member_function_changed', array['person'], 'Mudou a função de uma pessoa do escritório.'),
  ('core.member_role_changed', array['person'], 'Mudou o papel de uma pessoa na conta do escritório.'),
  ('core.member_removed', array['person'], 'Tirou uma pessoa do escritório.'),
  ('core.member_left', array['person'], 'Saiu do escritório.'),
  ('core.ownership_transferred', array['person'], 'Passou a titularidade do escritório.'),
  ('core.profile_changed', array['person'], 'Mudou os próprios dados da conta.'),
  ('core.bar_registration_added', array['person'], 'Acrescentou uma inscrição na OAB.'),
  ('core.bar_registration_removed', array['person'], 'Tirou uma inscrição na OAB.'),
  ('core.firm_renamed', array['person'], 'Mudou o nome do escritório.'),
  ('core.firm_office_set', array['person'], 'Mudou onde o escritório está.'),
  ('docs.file_reserved', array['person', 'system'], 'Reservou o envio de um arquivo.'),
  ('docs.file_stored', array['system'], 'Mediu um arquivo e o guardou.'),
  ('docs.file_rejected', array['system'], 'Mediu um arquivo e o recusou.'),
  ('docs.file_expired', array['system'], 'Encerrou a reserva de um arquivo que não chegou.'),
  ('docs.file_taken_back', array['system'], 'Devolveu um arquivo que nada usou.')
on conflict (action) do update set actor_types = excluded.actor_types, description = excluded.description;
