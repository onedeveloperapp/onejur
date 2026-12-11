-- Whether the record now has what an incomplete paper lacked (parity CA-047): the claimant's CPF, their whole address,
-- a signer of the firm with a registration at the bar, each only where the paper said it was missing. The rule that
-- fills the paper (@onejur/rules/papeis) stays the judge; this only keeps an incomplete paper from being tried again
-- before anything changed.
create or replace function private.paper_ready(p_paper uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select x.state = 'incomplete'
    and (not 'grantor_cpf' = any (x.missing) or pe.cpf is not null)
    and (not 'grantor_address' = any (x.missing)
         or (pe.postal_code is not null and pe.street is not null and pe.city is not null and pe.uf is not null))
    and (not 'attorneys' = any (x.missing)
         or exists (select 1 from core.firm_signers s join core.bar_registrations b on b.user_id = s.user_id
                    where s.org_id = x.org_id))
  from docs.case_papers x
  join cases.parties pa on pa.id = x.party_id
  join core.people pe on pe.id = pa.person_id
  where x.id = p_paper
$$;
