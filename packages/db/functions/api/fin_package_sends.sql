-- The packages of a month sent to the accountant (FI-075), to who reads the books, the newest first: where each stands
-- (reserved or sending, sent, failed, skipped, unconfirmed), when, to which address and whether the e-mail went only to
-- the stand-in (simulated). Five at most. Empty with the books closed or below the level that reads them.
drop function if exists api.fin_package_sends(date);
create or replace function api.fin_package_sends(p_month date) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('state', n.state, 'reason', n.reason, 'email', n.recipient,
                                               'at', coalesce(n.sent_at, n.reserved_at))
                            order by n.reserved_at desc), '[]'::jsonb)
  from (
    select x.* from ops.outbound_notices x
    where x.org_id = private.firm() and private.aal_ok() and private.finance_reads()
      and x.kind = 'fin.accountant_package' and x.subject_type = 'fin_month'
      and x.subject_id = to_char(date_trunc('month', p_month), 'YYYY-MM')
    order by x.reserved_at desc
    limit 5
  ) n
$$;
