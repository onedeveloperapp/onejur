-- Whether an incomplete paper may be tried again (parity CA-047, IA-053): the record now has each fact the paper said
-- was missing (the claimant's CPF, whole address, nationality, marital status, profession, birth, e-mail, telephone; a
-- signer of the firm with a registration at the bar; the opponent and the subject never yet, which the planned lawsuit
-- brings), or the firm's model of the paper changed since it waited (its marks may be others now). The rule that fills
-- the paper (@onejur/rules/papeis) stays the judge; this only keeps an incomplete paper from being tried again before
-- anything changed.
create or replace function private.paper_ready(p_paper uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select x.state = 'incomplete'
    and (
      exists (select 1 from docs.models m where m.org_id = x.org_id
              and m.document = case x.kind when 'fee_contract' then 'contrato' else 'procuracao' end
              and m.updated_at > x.state_since)
      or (
        (not 'grantor_cpf' = any (x.missing) or pe.cpf is not null)
        and (not 'grantor_address' = any (x.missing)
             or (pe.postal_code is not null and pe.street is not null and pe.city is not null and pe.uf is not null))
        and (not 'grantor_nationality' = any (x.missing) or pe.nationality is not null)
        and (not 'grantor_marital_status' = any (x.missing) or pe.marital_status is not null)
        and (not 'grantor_profession' = any (x.missing) or pe.profession is not null)
        and (not 'grantor_birth' = any (x.missing) or pe.birth_date is not null)
        and (not 'grantor_email' = any (x.missing) or pe.email is not null)
        and (not 'grantor_phone' = any (x.missing) or pe.phone is not null)
        and not ('opponent' = any (x.missing) or 'subject' = any (x.missing))
        and (not 'attorneys' = any (x.missing)
             or exists (select 1 from core.firm_signers s join core.bar_registrations b on b.user_id = s.user_id
                        where s.org_id = x.org_id))))
  from docs.case_papers x
  join cases.parties pa on pa.id = x.party_id
  join core.people pe on pe.id = pa.person_id
  where x.id = p_paper
$$;
