-- What the worker splits a release from (FI-056, FI-057): the money received (value, day, path), the lawsuit's
-- claimants in order (each party, their person, whether a minor; a lawsuit with no claimants recorded takes the case's
-- claimants), the case's success fee (percent, minimum, the settlement's percent, whether the lawsuit was settled),
-- whether the client signed the fee contract (which lets the firm keep its fee: Código de Ética da OAB, art. 48, § 2º),
-- the costs the firm advanced with their receipt that the client still owes back, the business days a part is passed
-- on in (client_money.transfer_days), the days the lawsuit's court was closed after the money came, and the alvará's
-- success fee (its fact, whether billed, the books' first day). Null for a release that is gone or already split.
create or replace function worker.fin_split_target(p_release uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', r.org_id,
    'case_id', r.case_id,
    'fact_id', r.fact_id,
    'path', r.path,
    'received_cents', r.received_cents,
    'received_on', r.received_on,
    'claimants', coalesce(
      (select jsonb_agg(jsonb_build_object('partyId', x.party_id, 'personId', p.person_id, 'minor', x.reason = 'minor',
                                           'ownCents', null) order by x.position, x.party_id)
       from lawsuits.claimants x join cases.parties p on p.id = x.party_id
       where x.lawsuit_id = r.lawsuit_id),
      (select jsonb_agg(jsonb_build_object('partyId', p.id, 'personId', p.person_id,
                                           'minor', exists (select 1 from cases.parties g where g.guardian_of = p.id),
                                           'ownCents', null) order by p.position, p.added_at)
       from cases.parties p where p.case_id = r.case_id and p.role = 'author'),
      '[]'::jsonb),
    'success_percent', coalesce(cf.success_percent, 0),
    'success_min_cents', coalesce(cf.success_min_cents, 0),
    'settlement_percent', cf.settlement_percent,
    'settlement', exists (select 1 from lawsuits.facts a where a.lawsuit_id = r.lawsuit_id and a.kind = 'acordo'
                          and a.status <> 'corrected'),
    'fees_authorized', exists (
      select 1 from docs.case_papers p join docs.signature_envelopes e on e.paper_id = p.id and e.state = 'signed'
      where p.case_id = r.case_id and p.kind = 'fee_contract'),
    'costs_cents', coalesce((
      select sum(case when b.id is not null then b.cents - b.paid_cents else c.cents end)
      from fin.case_costs c
      left join fin.bills b on b.id = c.bill_id
      where c.case_id = r.case_id and c.paid_by = 'firm' and c.owed_by = 'client' and c.absorbed_at is null
        and c.file_id is not null and (b.id is null or b.status = 'open')), 0),
    'transfer_days', coalesce(((select private.knobs()) -> 'client_money' ->> 'transfer_days')::int, 5),
    'closed', coalesce((
      select jsonb_agg(distinct k.day order by k.day)
      from ref.calendar_days k
      join lawsuits.lawsuits l on l.id = r.lawsuit_id and k.court = l.court
      where k.kind = 'closed' and k.day > r.received_on and k.day <= r.received_on + 60
        and (cardinality(k.comarcas) = 0 or l.comarca = any (k.comarcas))
        and (cardinality(k.proceeding_kinds) = 0 or l.kind = any (k.proceeding_kinds))), '[]'::jsonb),
    'success_billed', exists (select 1 from fin.bills b where b.org_id = r.org_id
                              and b.origin_key = 'success:' || r.fact_id::text),
    'opened_on', private.finance_opened_on(r.org_id)
  )
  from fin.releases r
  left join fin.case_finance cf on cf.case_id = r.case_id
  where r.id = p_release and r.status = 'pending'
$$;
