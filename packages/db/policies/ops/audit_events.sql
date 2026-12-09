-- The trail of a firm is read by its owner and its admins (parity OP-020); the operator reads it through admin
-- functions. Restrictive, on top of the generated isolation and second-factor policies.
drop policy if exists owners_read on ops.audit_events;
create policy owners_read on ops.audit_events as restrictive for select to authenticated
  using ((select private.firm_role()) in ('owner', 'admin'));
