-- The client's page by its token, in one read (docs/PLANO.md 4.3; parity CA-063, CA-066, CA-067, CA-072): the token
-- resolved once. A link that does not exist says none; one ended or past its days says so, in the firm's brand and with
-- the firm's WhatsApp (its one number, the firm's contact, never a simulated one) to ask for a new one; an
-- open one gives the firm's name, colour and logo, the client's first name, the case's number and area, with whom the
-- case is, and what they sign with their own address at the provider; once a lawsuit is in court, its next hearing
-- (the day, the hour in its zone, how it is held, where or by which address) and its latest movements in the court's
-- words; never another claimant's data nor the firm's note. Counted (p_count), the visit is kept apart from the marks and the first opening moves the case to the client;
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
                        then jsonb_build_object('bucket', lf.bucket, 'path', lf.path) end,
           'whatsapp', (select n.display_phone from msg.numbers n
                        where n.org_id = f.id and n.state = 'active' and n.provider <> 'simulator'))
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
    -- The process notices on the client's WhatsApp (parity AT-058; the owner, 2026-11-03): whether the person has one,
    -- and whether they stopped the notices (by SAIR, on this link or asking the firm).
    'notices', (select jsonb_build_object('phone', private.wa_of(p.phone) is not null,
                                          'stopped', exists (select 1 from msg.stops t where t.org_id = s.org_id
                                                             and t.wa_id = private.wa_of(p.phone)))
                from cases.parties x join core.people p on p.id = x.person_id where x.id = s.party_id),
    -- The client's word about the firm's marketing, apart from the notices (api.link_marketing).
    'marketing', (select jsonb_build_object('off', p.marketing_off_at is not null)
                  from cases.parties x join core.people p on p.id = x.person_id where x.id = s.party_id),
    -- The next hearing of the case, while it is to come (or under way, three hours from its start), and the latest
    -- five movements of its lawsuits as the court wrote them.
    'hearing', (select jsonb_build_object('kind', h.kind, 'starts_at', h.starts_at, 'zone', h.zone, 'mode', h.mode,
                                         'place', h.place, 'link', h.link)
                from lawsuits.hearings h
                where h.case_id = s.case_id and h.org_id = s.org_id and h.status = 'scheduled'
                  and h.starts_at > now() - interval '3 hours'
                order by h.starts_at limit 1),
    'movements', coalesce((select jsonb_agg(jsonb_build_object('at', m.at, 'title', m.title) order by m.at desc)
                           from (select x.at, x.title from lawsuits.movements x
                                 where x.case_id = s.case_id and x.org_id = s.org_id
                                 order by x.at desc limit 5) m), '[]'::jsonb),
    'files_left', greatest(0, coalesce(((select private.knobs()) ->> 'link_files_max')::int, 60)
                              - (select count(*) from docs.case_documents d where d.link_id = s.id))
  ) || private.link_facts(s.case_id, s.party_id)
    -- The client's money and their receipts (FI-064), hidden while the firm's books are closed.
    || jsonb_build_object('money', private.finance_link_money(s.org_id, s.case_id, s.party_id));
end
$$;
