-- Whether who reads manages the firm's team (parity TR-059, TR-061 to TR-063): its titular or an admin, the same who
-- invite. The CPF, the document and the reason of an exit are theirs to read, and the admission, the bond and the exit
-- theirs to write. A definer, like private.firm_role(); never in a support visit, which writes nothing.
create or replace function private.team_manages() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select m.role in ('owner', 'admin') from core.memberships m where m.user_id = auth.uid()), false)
$$;
