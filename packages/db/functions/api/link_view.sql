-- The client's page by its token, in one read (docs/PLANO.md 4.3; parity CA-063, CA-066, CA-067, CA-072): the token
-- resolved once. A link that does not exist says none; one ended or past its days says so, in the firm's brand; an
-- open one gives the firm's name, colour and logo, the client's first name, the case's number and area, with whom the
-- case is, and what they sign with their own address at the provider; never another claimant's data nor the firm's
-- note. Counted (p_count), the visit is kept apart from the marks and the first opening moves the case to the client;
-- a messenger's preview robot is read with p_count false and leaves no trace. Called by the app's server role, never
-- by a session.
drop function if exists api.link_view(text, boolean);
create or replace function api.link_view(p_token text, p_count boolean) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a core.access_links;
  s cases.client_link_state;
  v_firm jsonb;
  v_state text;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{16,64}$' then
    return jsonb_build_object('state', 'none');
  end if;
  select * into a from core.access_links l
  where l.token_hash = sha256(convert_to(p_token, 'UTF8')) and l.purpose = 'client' and l.subject_type = 'client_link';
  if not found then
    return jsonb_build_object('state', 'none');
  end if;
  select * into s from cases.client_link_state x where x.id::text = a.subject_id and x.org_id = a.org_id;
  if not found then
    return jsonb_build_object('state', 'none');
  end if;

  select jsonb_build_object(
           'name', f.name,
           'color', b.color,
           'logo', case when b.logo_file_id is not null and lf.state = 'stored'
                        then jsonb_build_object('bucket', lf.bucket, 'path', lf.path) end)
    into v_firm
  from core.firms f
  left join core.firm_brands b on b.org_id = f.id
  left join docs.files lf on lf.id = b.logo_file_id
  where f.id = s.org_id;

  v_state := case
    when s.ended_at is not null or a.revoked_at is not null then 'ended'
    when s.expires_at <= now() or (a.expires_at is not null and a.expires_at <= now()) then 'expired'
    else 'open'
  end;
  if v_state <> 'open' then
    return jsonb_build_object('state', v_state, 'firm', v_firm);
  end if;

  if p_count then
    insert into cases.link_visits as v (link_id, opens, last_at) values (s.id, 1, now())
    on conflict (link_id) do update set opens = v.opens + 1, last_at = excluded.last_at;
    if s.opened_at is null then
      update cases.client_link_state set opened_at = now() where id = s.id;
      perform private.record_event('case', s.case_id::text, s.org_id, 'case.link_opened', jsonb_build_object('link', s.id));
      perform private.enqueue('cases.state', s.case_id::text, s.org_id);
    end if;
  end if;

  return jsonb_build_object(
    'state', 'open',
    'firm', v_firm,
    'expires_at', s.expires_at,
    'person', (select jsonb_build_object('first_name', split_part(btrim(p.full_name), ' ', 1))
               from cases.parties x join core.people p on p.id = x.person_id where x.id = s.party_id),
    'case', (select jsonb_build_object('number', c.number, 'area', ar.name, 'stage', c.stage,
                                       'holder', st.holder, 'why', st.why)
             from cases.cases c
             left join core.firm_areas ar on ar.id = c.area_id
             left join cases.case_state st on st.case_id = c.id
             where c.id = s.case_id),
    -- What the case asks of this client (theirs and the case's own), each with where it stands and, refused, the
    -- reason they read; never another claimant's.
    'needs', coalesce((select jsonb_agg(jsonb_build_object(
                         'id', n.id, 'key', n.key, 'name', n.name, 'kind', n.kind, 'essential', n.essential,
                         'state', n.state, 'reason', n.reason,
                         'sent', (select count(*) from docs.case_documents d where d.need_id = n.id and d.state <> 'sending'))
                         order by n.essential desc, n.created_at, n.key)
                       from cases.needs n
                       where n.case_id = s.case_id and (n.party_id = s.party_id or n.party_id is null)), '[]'::jsonb),
    -- What this client signs (parity CA-072): each issued paper of theirs by its newest request to sign, with their
    -- own address at the provider while it waits; never another claimant's.
    'signatures', coalesce((select jsonb_agg(jsonb_build_object(
                              'id', e.id, 'kind', x.kind, 'state', e.state, 'method', e.method,
                              'url', case when e.state = 'open' then sg ->> 'sign_url' end,
                              'signed_at', coalesce(e.signed_at::text, sg ->> 'signed_at'))
                              order by x.created_at)
                            from docs.case_papers x
                            join lateral (select y.* from docs.signature_envelopes y
                                          where y.paper_id = x.id and y.document_id = x.document_id
                                          order by y.created_at desc limit 1) e on true
                            left join lateral (select z from jsonb_array_elements(e.signers) z
                                               where z ->> 'party_id' = s.party_id::text limit 1) w(sg) on true
                            where x.case_id = s.case_id and x.party_id = s.party_id and x.state = 'issued'
                              and e.state in ('open', 'signed')), '[]'::jsonb),
    -- The client's account (parity CA-073): whether the case asks it now (its papers signed), how many came and where
    -- they stand, and the order of the facts to confirm, only once it is the case's (ready) and while not answered.
    'account', (select jsonb_build_object(
                  'asked', exists (select 1 from docs.case_papers x where x.case_id = s.case_id and x.state = 'issued')
                           and not exists (select 1 from docs.case_papers x
                                           left join lateral (select y.state from docs.signature_envelopes y
                                                              where y.paper_id = x.id and y.document_id = x.document_id
                                                              order by y.created_at desc limit 1) e on true
                                           where x.case_id = s.case_id and x.state = 'issued'
                                             and e.state is distinct from 'signed'),
                  'sent', (select count(*) from cases.accounts w where w.case_id = s.case_id and w.state <> 'sending'),
                  'transcribing', (select count(*) from cases.accounts w where w.case_id = s.case_id
                                   and w.state = 'transcribing'),
                  -- The questions about what the account lacks, still open, in the order they were asked.
                  'questions', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'question', n.question)
                                                          order by n.round, n.created_at)
                                         from cases.answers n where n.case_id = s.case_id and n.answer is null),
                                        '[]'::jsonb),
                  'order', (select jsonb_build_object('state', o.state, 'answer', o.client_answer,
                                                      'chronology', case when o.state = 'ready' then o.chronology end)
                            from cases.account_order o where o.case_id = s.case_id))),
    -- The process notices on the client's WhatsApp (parity AT-058; the owner, 2026-11-03): whether the person has one,
    -- and whether they stopped the notices (by SAIR, on this link or asking the firm).
    'notices', (select jsonb_build_object('phone', private.wa_of(p.phone) is not null,
                                          'stopped', exists (select 1 from msg.stops t where t.org_id = s.org_id
                                                             and t.wa_id = private.wa_of(p.phone)))
                from cases.parties x join core.people p on p.id = x.person_id where x.id = s.party_id),
    'files_left', greatest(0, coalesce(((select private.knobs()) ->> 'link_files_max')::int, 60)
                              - (select count(*) from docs.case_documents d where d.link_id = s.id))
  );
end
$$;
