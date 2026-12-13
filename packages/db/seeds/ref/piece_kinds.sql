-- The kinds of a piece of a lawsuit in course (parity IA-033, IA-054; docs/PLANO.md F5), from the old platform's
-- rows of 2026-12-08 (C:\AppsProjects\_sementes-one-2026-12-08): general, with the act each is in the juizado and in
-- the vara cível and what asks for it, which F6 reads. Inserted once: never over what the operator changed since.
insert into ref.piece_kinds (key, name, position, act_comum, act_juizado, from_actions, from_amount_step) values
  ($q$manifestacao$q$, $q$Manifestação$q$, 10, $q$manifestacao$q$, $q$manifestacao$q$, array[$q$manifestacao$q$,$q$prazo$q$]::text[], null),
  ($q$juntada_documento$q$, $q$Petição de juntada de documento$q$, 20, $q$manifestacao_documentos$q$, $q$manifestacao_documentos$q$, array[$q$juntar_documento$q$]::text[], null),
  ($q$replica$q$, $q$Réplica$q$, 30, $q$replica$q$, $q$replica$q$, array[$q$replica$q$]::text[], null),
  ($q$contrarrazoes$q$, $q$Contrarrazões$q$, 40, $q$contrarrazoes_apelacao$q$, $q$contrarrazoes_recurso_inominado$q$, array[$q$contrarrazoes$q$]::text[], null),
  ($q$embargos$q$, $q$Embargos de declaração$q$, 50, $q$embargos_declaracao$q$, $q$embargos_declaracao$q$, array[$q$embargos$q$]::text[], null),
  ($q$recurso$q$, $q$Recurso$q$, 60, $q$apelacao$q$, $q$recurso_inominado$q$, array[$q$recurso$q$]::text[], null),
  ($q$cumprimento$q$, $q$Cumprimento de sentença$q$, 70, null, null, array[$q$cumprimento$q$]::text[], $q$cumprimento$q$),
  ($q$levantamento$q$, $q$Pedido de levantamento$q$, 80, null, null, array[$q$levantamento$q$]::text[], $q$levantamento$q$),
  ($q$complementacao$q$, $q$Pedido de complementação do depósito$q$, 90, null, null, '{}'::text[], $q$complementacao$q$)
on conflict (key) do nothing;
