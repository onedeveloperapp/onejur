-- The copies in the operator's console (/admin/copias; parity OP-033, OP-034): only the role operator, at aal2.
grant execute on function
  admin.backups(),
  admin.backup_now(),
  admin.backup_link(bigint)
to operator;
