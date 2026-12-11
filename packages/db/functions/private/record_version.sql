-- Keeps the picture of a row before a change (parity ID-066, OP-023), on the tables that carry the trigger: the
-- acceptances, the subscriptions and the invoices. A change that changes nothing but updated_at keeps nothing; a
-- deletion keeps nothing either, since it only comes with the firm or the person, and the pictures go with them.
create or replace function private.record_version() returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
declare
  was jsonb := to_jsonb(old);
begin
  if (was - 'updated_at') = (to_jsonb(new) - 'updated_at') then
    return null;
  end if;
  insert into ops.record_versions (table_name, row_id, org_id, user_id, changed_by, before)
  values (tg_table_schema || '.' || tg_table_name, old.id, (to_jsonb(new) ->> 'org_id')::uuid,
    (to_jsonb(new) ->> 'user_id')::uuid, auth.uid(), was);
  return null;
end
$$;
