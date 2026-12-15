-- What the worker writes the accountant's package from (fin.accountant_package; FI-075), read after the send began:
-- the firm's name, what the package carries (private.finance_package_data, the same as the download), and who sent it,
-- by name and e-mail, so the accountant's reply goes to them. Null when the firm or the month is gone.
create or replace function worker.finance_package_read(p_org uuid, p_month text, p_sender uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select private.finance_package_data(f.id, to_date(p_month || '-01', 'YYYY-MM-DD'))
    || jsonb_build_object(
      'firm', f.name,
      'sender_name', (select p.display_name from core.profiles p where p.id = p_sender),
      'sender_email', (select u.email from auth.users u where u.id = p_sender
                         and exists (select 1 from core.memberships m where m.user_id = u.id and m.org_id = f.id)))
  from core.firms f
  where f.id = p_org and p_month ~ '^[0-9]{4}-[0-9]{2}$'
$$;
