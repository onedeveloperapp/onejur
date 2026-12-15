-- What the rule fechamento-v1 reads of a case (parity CA-012, TR-056): when each paper of it came back signed, each
-- document it needs with whether it is essential, its state and since when, the closing already kept (a case closes
-- once) and the revision of the case's facts these were read at. Null for a case that is gone.
create or replace function worker.closing_facts(p_case uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', c.org_id,
    'rev', private.case_rev(c.id),
    'signed', coalesce((select jsonb_agg(e.signed_at order by e.signed_at)
                        from docs.signature_envelopes e
                        where e.case_id = c.id and e.state = 'signed' and e.signed_at is not null), '[]'::jsonb),
    'needs', coalesce((select jsonb_agg(jsonb_build_object('essential', n.essential, 'state', n.state,
                                                           'since', n.state_since) order by n.created_at, n.id)
                       from cases.needs n where n.case_id = c.id), '[]'::jsonb),
    'kept', (select jsonb_build_object('signedAt', k.signed_at, 'papersAt', k.papers_at, 'closedAt', k.closed_at,
                                       'closedOn', k.closed_on::text, 'ruleVersion', k.rule_version)
             from cases.closings k where k.case_id = c.id))
  from cases.cases c
  where c.id = p_case
$$;
