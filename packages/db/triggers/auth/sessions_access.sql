-- The trail of entries (private.access_record; parity OP-022, ID-014): each session opened, and each session raised
-- past the second factor.
drop trigger if exists access_from_sessions on auth.sessions;
create trigger access_from_sessions
  after insert on auth.sessions
  for each row execute function private.access_record();

drop trigger if exists access_factor_from_sessions on auth.sessions;
create trigger access_factor_from_sessions
  after update of aal on auth.sessions
  for each row when (old.aal is distinct from new.aal)
  execute function private.access_record();
