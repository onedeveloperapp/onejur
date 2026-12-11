-- The person confirmed a new address to sign in with (parity ID-039): on the record, without either address. A definer:
-- the trigger runs as the sign-in service.
create or replace function private.on_email_changed() returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid;
begin
  select m.org_id into firm from core.memberships m where m.user_id = new.id;
  perform private.record_audit('core.email_changed', firm, 'person', new.id::text);
  if firm is not null then
    perform private.mark_firm(firm, 'equipe');
  end if;
  return null;
end
$$;
