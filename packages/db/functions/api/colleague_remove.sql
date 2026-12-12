-- A colleague taken off the firm's list (parity AT-028): OneJur refers them no more; the referrals made stay.
create or replace function api.colleague_remove(p_id uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
begin
  if not private.attendant_manager() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update msg.colleagues set removed_at = now(), removed_by = auth.uid(), updated_at = now()
  where id = p_id and org_id = firm and removed_at is null;
  if found then
    perform private.record_audit('msg.colleague_removed', firm, 'colleague', p_id::text, '{}'::jsonb);
  end if;
  return found;
end
$$;
