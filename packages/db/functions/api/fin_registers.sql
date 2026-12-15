-- The firm's registers of the books (FI-004 to FI-006), for the forms and the settings' cards: the categories, the
-- cost centers and the accounts with their state, archived ones last and said as such. To who reads the books, or to
-- who enters (the panel of an entry reads them when it opens). Empty with the books closed.
create or replace function api.fin_registers() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when private.aal_ok() and private.finance_reads()
                   and private.finance_opened_on(private.firm()) is not null then
    jsonb_build_object(
      'categories', coalesce((
        select jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'name', c.name, 'code', c.code,
                                            'dre_line', c.dre_line, 'dfc_line', c.dfc_line,
                                            'archived', c.archived_at is not null, 'archived_reason', c.archived_reason,
                                            'used', exists (select 1 from fin.entries e where e.category_id = c.id)
                                                    or exists (select 1 from fin.bills b where b.category_id = c.id))
                         order by c.archived_at is not null, c.position, c.name)
        from fin.categories c where c.org_id = private.firm()), '[]'::jsonb),
      'centers', coalesce((
        select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'area_id', x.area_id,
                                            'archived', x.archived_at is not null, 'archived_reason', x.archived_reason)
                         order by x.archived_at is not null, x.name)
        from fin.cost_centers x where x.org_id = private.firm()), '[]'::jsonb),
      'accounts', coalesce((
        select jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'name', a.name, 'institution', a.institution,
                                            'number_tail', a.number_tail, 'opening_cents', a.opening_cents,
                                            'closing_day', a.closing_day, 'due_day', a.due_day,
                                            'archived', a.archived_at is not null, 'archived_reason', a.archived_reason,
                                            'balance_cents', coalesce(s.balance_cents, a.opening_cents),
                                            'client_money_cents', coalesce(s.client_money_cents, 0),
                                            'lines_waiting', coalesce(s.lines_waiting, 0),
                                            'last_statement_on', s.last_statement_on,
                                            'bank_balance_on', s.bank_balance_on, 'gap_cents', s.gap_cents,
                                            'used', exists (select 1 from fin.entries e where e.account_id = a.id))
                         order by a.archived_at is not null, a.name)
        from fin.accounts a left join fin.account_state s on s.account_id = a.id
        where a.org_id = private.firm()), '[]'::jsonb))
  end
$$;
