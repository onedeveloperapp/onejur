-- The client's money on their own link (FI-064), part of the page's one read (api.link_view): their parts of each
-- release and those of a minor they answer for, with what the firm kept by the contract, what is held and why, what is
-- passed on and when, and whether they confirmed it; the account they receive in, by its last digits; whether money is
-- expected on the case (the account is asked from then on); and the receipts and statements of account issued to them,
-- to download. Hidden (null) while the firm's books are closed. Nothing of another claimant.
create or replace function private.finance_link_money(p_org uuid, p_case uuid, p_party uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with me as (select x.person_id from cases.parties x where x.id = p_party and x.case_id = p_case),
  mine as (
    select s.* from fin.shares s, me
    where s.case_id = p_case
      and (s.person_id = me.person_id
           or (s.minor and exists (select 1 from cases.parties g where g.guardian_of = s.party_id
                                   and g.person_id = me.person_id)))
  )
  select case when private.finance_opened_on(p_org) is null then null else jsonb_build_object(
    'expected', exists (
      select 1 from lawsuits.facts f
      where f.case_id = p_case and f.status <> 'corrected'
        and (f.kind in ('acordo', 'deposito', 'alvara') or (f.kind = 'sentenca' and f.result in ('procedente', 'parcial')))),
    'shares', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'minor', s.minor, 'gross_cents', s.gross_cents, 'fees_cents', s.fees_cents,
               'costs_cents', s.costs_cents, 'held_cents', s.held_cents, 'payable_cents', s.payable_cents,
               'status', s.status, 'due_on', s.due_on, 'paid_on', s.paid_on,
               'confirmed_at', s.client_confirmed_at,
               'name', case when s.minor then (select split_part(btrim(p.full_name), ' ', 1) from core.people p
                                               where p.id = s.person_id) end)
             order by s.due_on nulls last, s.id)
      from mine s), '[]'::jsonb),
    'account', (select jsonb_build_object('kind', a.kind, 'ends', right(coalesce(a.pix_key, a.account), 4),
                                          'bank', a.bank)
                from fin.client_accounts a, me where a.person_id = me.person_id),
    'papers', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'cents', x.cents, 'paid_on', x.paid_on)
             order by x.paid_on desc, x.created_at desc)
      from fin.client_papers x, me
      where x.case_id = p_case and x.status = 'issued'
        and (x.person_id = me.person_id or x.share_id in (select s.id from mine s))), '[]'::jsonb)) end
$$;
