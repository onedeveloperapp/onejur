-- What the worker issues a client's paper from (FI-033, FI-063, FI-091), while it is asked and not issued: the firm's
-- name and its own document (core.firm_profile, never the billing of OneJur's subscription: FI-A21), the firm's paper
-- when its letterhead is ready and confirmed (else a blank sheet), the case's number, and what the paper says: of a
-- receipt, who paid, their CPF, the value, the day and what it was for; of a statement of account, the client and their
-- CPF, whether a minor, the lawsuit and its court, the path the money took, what the court released and when, the
-- client's part, the fees kept with the case's percent, the costs, what was held and why, what was passed on and when,
-- and the account it went to by its last digits. Null for a paper that is gone, void, issued or not asked.
create or replace function worker.fin_paper_target(p_paper uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', x.org_id,
    'kind', x.kind,
    'round', x.round,
    'attempts', x.attempts,
    'case_number', c.number,
    'firm', jsonb_build_object('name', f.name, 'document', fp.cnpj),
    'letterhead', (select jsonb_build_object('bucket', lf.bucket, 'path', lf.path,
                     'first', l.paper -> 'first', 'rest', l.paper -> 'rest')
                   from core.firm_letterheads l
                   join docs.files lf on lf.id = l.paper_file_id and lf.state = 'stored'
                   where l.org_id = x.org_id and l.state = 'ready' and l.confirmed_at is not null),
    'cents', x.cents,
    'paid_on', x.paid_on,
    'payer', x.payer,
    'about', x.about,
    'person', (select jsonb_build_object('name', p.full_name, 'cpf', p.cpf) from core.people p where p.id = x.person_id),
    'statement', case when x.kind = 'prestacao' then (
      select jsonb_build_object(
        'minor', s.minor,
        'cnj', ls.cnj,
        'court', ls.court,
        'path', r.path,
        'released_cents', r.received_cents,
        'released_on', r.received_on,
        'gross_cents', s.gross_cents,
        'fees_cents', s.fees_cents,
        'fees_percent', (select case when exists (select 1 from lawsuits.facts a where a.lawsuit_id = r.lawsuit_id
                                                  and a.kind = 'acordo' and a.status <> 'corrected')
                                      and cf.settlement_percent is not null
                                     then cf.settlement_percent else cf.success_percent end
                         from fin.case_finance cf where cf.case_id = s.case_id),
        'costs_cents', s.costs_cents,
        'held_cents', s.held_cents,
        'held', s.held,
        'payable_cents', s.payable_cents,
        'paid_on', s.paid_on,
        'account', (select jsonb_build_object('kind', a.kind, 'ends', right(coalesce(a.pix_key, a.account), 4))
                    from fin.client_accounts a where a.person_id = s.person_id))
      from fin.shares s
      join fin.releases r on r.id = s.release_id
      left join lawsuits.lawsuits ls on ls.id = r.lawsuit_id
      where s.id = x.share_id) end
  )
  from fin.client_papers x
  join cases.cases c on c.id = x.case_id
  join core.firms f on f.id = x.org_id
  left join core.firm_profile fp on fp.org_id = x.org_id
  where x.id = p_paper and x.status = 'owed' and x.requested_at is not null
$$;
