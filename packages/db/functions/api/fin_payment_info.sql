-- How the firm's client pays it (FI-034) and whether its reminders are on (FI-035, FI-040), for the books' settings and
-- the reminders' line: to who reads the books, or who manages the firm account (who turns the reminders on). Null to
-- anybody else, or with the books closed.
create or replace function api.fin_payment_info() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'pix_kind', s.pix_kind, 'pix_key', s.pix_key, 'beneficiary', s.beneficiary, 'link', s.pay_link,
    'reminders_on', s.reminders_on, 'reminders_at', s.reminders_at,
    'manages', coalesce(private.firm_role()::text, '') in ('owner', 'admin'),
    'configures', private.finance_level() = 'configure')
  from fin.firm_settings s
  where s.org_id = private.firm() and s.opened_on is not null and private.aal_ok()
    and (private.finance_reads() or coalesce(private.firm_role()::text, '') in ('owner', 'admin'))
$$;
