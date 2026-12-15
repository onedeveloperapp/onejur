-- A person's page in one read (parity CA-096; docs/PLANO.md 4.3), for a person of the firm at aal2: their record with
-- what OneJur read of a document per field, their cases with the state the rule stored, the documents they sent with
-- where each stands, the papers issued for them with their signature, and whether the books say they owe a bill past
-- its day (FI-082). Null for a person not of the reader's firm.
drop function if exists api.person_page(uuid);
create or replace function api.person_page(p_person uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'person', jsonb_build_object(
      'id', p.id, 'full_name', p.full_name, 'cpf', p.cpf, 'birth_date', p.birth_date, 'nationality', p.nationality,
      'marital_status', p.marital_status, 'profession', p.profession, 'email', p.email, 'phone', p.phone,
      'postal_code', p.postal_code, 'street', p.street, 'address_number', p.address_number,
      'complement', p.complement, 'district', p.district, 'city', p.city, 'uf', p.uf, 'read', p.read,
      'funnel_stage', p.funnel_stage, 'funnel_since', p.funnel_since, 'created_at', p.created_at,
      'marketing_off', case when p.marketing_off_at is null then null else jsonb_build_object(
        'at', p.marketing_off_at, 'how', p.marketing_off_how,
        'by', (select pr.display_name from core.profiles pr where pr.id = p.marketing_off_by)) end,
      -- The person's newest answer about the firm's broadcasts on the WhatsApp (D35; AT-067), and its revocation.
      'broadcast', (select jsonb_build_object('answer', a.answer, 'at', a.answered_at, 'revoked_at', a.revoked_at,
                                              'revoked_how', a.revoked_how)
                    from msg.authorizations a where a.person_id = p.id and a.org_id = p.org_id
                      and (a.revoked_how is null or a.revoked_how <> 'new_answer')
                    order by a.answered_at desc limit 1),
      -- The person's data at their request (CA-098): erased when, and whether the reader decides for the firm.
      'erased_at', p.erased_at,
      'data_decides', private.firm_decider(),
      -- A bill to receive the person answers for is past its day (FI-082): the day it fell due, never the value, said
      -- once the firm opened its books; whether the reader reads the books, for the way to them.
      'overdue', case when p.overdue_since is not null and private.finance_opened_on(p.org_id) is not null
                 then jsonb_build_object('since', p.overdue_since, 'books', private.finance_reads()) end),
    'cases', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'number', c.number, 'area', a.name, 'stage', c.stage, 'holder', s.holder, 'why', s.why,
        'stagnant', coalesce(s.stagnant_after <= now(), false), 'opened_at', c.opened_at)
        order by c.opened_at desc, c.number desc)
      from cases.cases c
      left join cases.case_state s on s.case_id = c.id
      left join core.firm_areas a on a.id = c.area_id
      where c.org_id = p.org_id
        and exists (select 1 from cases.parties x where x.case_id = c.id and x.person_id = p.id)), '[]'::jsonb),
    'documents', coalesce((
      select jsonb_agg(d.doc order by d.at desc)
      from (
        select jsonb_build_object(
          'id', cd.id, 'name', coalesce(n.name, cd.kind), 'state', cd.state, 'case', c.id, 'number', c.number,
          'sent_at', coalesce(cd.sent_at, cd.created_at),
          'file', jsonb_build_object('name', f.name, 'mime', f.mime, 'bucket', f.bucket, 'path', f.path,
                                     'state', f.state)) as doc,
          coalesce(cd.sent_at, cd.created_at) as at
        from docs.case_documents cd
        join cases.parties x on x.id = cd.party_id
        join cases.cases c on c.id = cd.case_id
        join docs.files f on f.id = cd.file_id
        left join cases.needs n on n.id = cd.need_id
        where x.person_id = p.id and cd.org_id = p.org_id and cd.state <> 'sending'
        order by coalesce(cd.sent_at, cd.created_at) desc
        limit 50) d), '[]'::jsonb),
    'papers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', cp.id, 'kind', cp.kind, 'state', cp.state, 'case', c.id, 'number', c.number,
        'signed', exists (select 1 from docs.signature_envelopes e
                          where e.paper_id = cp.id and e.document_id = cp.document_id and e.state = 'signed'),
        'since', cp.state_since)
        order by cp.created_at desc)
      from docs.case_papers cp
      join cases.parties x on x.id = cp.party_id
      join cases.cases c on c.id = cp.case_id
      where x.person_id = p.id and cp.org_id = p.org_id), '[]'::jsonb),
    -- The person's conversations on the firm's WhatsApp (parity CA-096, F4): the newest first, with who holds each.
    'conversations', coalesce((
      select jsonb_agg(jsonb_build_object('id', v.id, 'wa_id', v.wa_id, 'last_at', v.last_message_at,
                                          'preview', v.last_preview, 'holder', v.holder, 'unread', v.unread)
                       order by v.last_message_at desc nulls last)
      from msg.conversations v where v.person_id = p.id and v.org_id = p.org_id), '[]'::jsonb))
  from core.people p
  join core.memberships m on m.org_id = p.org_id and m.user_id = auth.uid()
  where p.id = p_person and p.org_id = private.firm() and private.aal_ok()
$$;
