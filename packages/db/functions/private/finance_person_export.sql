-- The books' branch of a person's data for their request to receive it (FI-066; LGPD; D10): their parts of the money a
-- court released (the case's number, the value, what the firm kept, held and passed on, and when) and the account they
-- receive in. Read by api.person_export, which asks first who may.
create or replace function private.finance_person_export(p_person uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'valores', coalesce((
      select jsonb_agg(jsonb_build_object('caso', c.number, 'liberado_em', r.received_on, 'parte', s.gross_cents,
                                          'honorarios', s.fees_cents, 'custos', s.costs_cents, 'retido', s.held_cents,
                                          'repassado', s.payable_cents, 'situacao', s.status, 'repassado_em', s.paid_on,
                                          'confirmado_em', s.client_confirmed_at)
             order by r.received_on, s.id)
      from fin.shares s join fin.releases r on r.id = s.release_id join cases.cases c on c.id = s.case_id
      where s.person_id = p_person), '[]'::jsonb),
    'conta_de_recebimento', (select jsonb_build_object('tipo', a.kind, 'pix', a.pix_key, 'banco', a.bank,
                                                       'agencia', a.agency, 'conta', a.account, 'dada_em', a.given_at)
                             from fin.client_accounts a where a.person_id = p_person))
$$;
