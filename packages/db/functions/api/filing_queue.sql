-- The firm's filing queue (parity TB-084, TB-087, TB-089): for each court's system, the lawsuits planned there in six
-- numbers (ready, being built, held, with no package, in a batch, filed with the receipt to come; one that may be at
-- the court is held), the ready ones the reader signs with the way they file there, whether they chose that way and
-- whether OneJur still learns that screen; the batches in course, whose turn it is, and those that stopped, with why;
-- and how many planned lawsuits wait for the platform to know their court's system. The numbers are those of the lists.
-- By hand is the firm's only way before who decides says its ways (none automated before the firm chose).
create or replace function api.filing_queue() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.court_reader();
  me uuid := auth.uid();
begin
  if firm is null then
    return null;
  end if;
  return jsonb_build_object(
    'test_firm', exists (select 1 from core.firm_entitlements e where e.org_id = firm and e.test_since is not null),
    'firm_ways', coalesce((select to_jsonb(f.ways) from filing.firm_settings f where f.org_id = firm),
                          '["hand"]'::jsonb),
    'can_decide', private.decides(),
    -- The filing terms in force, folded beside the risk where the firm or the reader turns an automated way on.
    'terms', private.filing_terms(),
    -- The reader's cloud signature (custody 1): the CPF they declared (its last digits) and their authorization's state.
    'my_cpf', (select '***.' || substr(l.cpf, 7, 3) || '-' || substr(l.cpf, 10, 2) from core.lawyer_cpfs l
               where l.user_id = me),
    'cloud', (select jsonb_build_object('connection', c.id, 'status', c.status, 'expires_at', c.expires_at,
                                        'provider', substr(c.provider, 5))
              from core.connections c where c.org_id = firm and c.owner_id = me and c.custody = 'cloud_signature'
                and c.status <> 'disconnected' order by c.updated_at desc limit 1),
    -- The reader's linked extension (parity TB-098): when, which version, and its id to end it; never its token.
    'extension', (select jsonb_build_object('link', e.id, 'linked_at', e.linked_at, 'version', e.version,
                                            'last_seen_at', e.last_seen_at, 'label', e.label)
                  from filing.extension_links e where e.user_id = me and e.org_id = firm and e.linked_at is not null
                    and e.ended_at is null order by e.linked_at desc limit 1),
    'pscs', coalesce((select jsonb_agg(jsonb_build_object('slug', p.slug, 'name', p.name) order by p.name)
                      from ref.psc_providers p where p.active), '[]'::jsonb),
    -- The planned lawsuits whose court's system is in no table yet: they wait for the platform, never for the firm.
    'unplaced', (select count(*) from lawsuits.lawsuits l
                 where l.org_id = firm and l.status = 'planned' and l.confirmed_at is not null
                   and not exists (select 1 from filing.packages k where k.lawsuit_id = l.id and k.status <> 'cancelled'
                                   and k.system is not null)
                   and coalesce(l.system, private.court_system_on(l.court, l.kind, l.comarca, current_date)) is null),
    'systems', coalesce((
      select jsonb_agg(x order by x ->> 'court', x ->> 'system')
      from (
        select jsonb_build_object(
          'court', r.court, 'system', r.sys,
          'name', (select y.name from ref.screen_systems y where y.court = r.court and y.system = r.sys),
          'signed', exists (select 1 from ref.court_systems y where y.court = r.court and y.system = r.sys
                            and y.signed_files = 'p7s'),
          'screen_ways', coalesce((select to_jsonb(y.ways) from ref.screen_systems y
                                   where y.court = r.court and y.system = r.sys), '[]'::jsonb),
          'screen_reading', exists (select 1 from ref.screen_systems y where y.court = r.court and y.system = r.sys
                                    and y.found_at is not null),
          'my_way', private.filing_way_of(me, firm, private.filing_system_key(r.court, r.sys)),
          'chosen', exists (select 1 from filing.lawyer_ways w where w.user_id = me and w.org_id = firm
                            and w.system_key = private.filing_system_key(r.court, r.sys)),
          -- Whether OneJur still learns this screen by the reader's way: its first filing stops at the court's summary.
          'learning', private.filing_way_of(me, firm, private.filing_system_key(r.court, r.sys)) in ('browser', 'extension')
                      and not exists (select 1 from ref.screen_maps m
                                      where m.system_key = private.screen_key_of(private.filing_system_key(r.court, r.sys))
                                        and m.status = 'trusted'),
          -- The reader's court login there (custody 2), as a state only: never the login itself.
          'login', (select jsonb_build_object('connection', c.id, 'status', c.status, 'since', c.updated_at,
                                              'check', c.court_check, 'checked_at', c.court_checked_at)
                    from core.connections c
                    where c.org_id = firm and c.owner_id = me and c.custody = 'court_login' and c.status <> 'disconnected'
                      and c.provider = 'court.' || lower(r.court) || '.' || r.sys
                    order by c.updated_at desc limit 1),
          'ready', count(*) filter (where r.ready),
          'building', count(*) filter (where r.building),
          'held', count(*) filter (where r.held),
          'none', count(*) filter (where r.package is null),
          'sending', count(*) filter (where r.sending),
          'receipt', count(*) filter (where r.receipt),
          'mine', coalesce(jsonb_agg(jsonb_build_object(
              'package', r.package, 'lawsuit', r.lawsuit, 'case_id', r.case_id, 'case_number', r.case_number,
              'client', r.client, 'files', r.files) order by r.created_at)
            filter (where r.ready and r.mine), '[]'::jsonb)) as x
        from (
          select l.court,
                 coalesce(k.system, l.system, private.court_system_on(l.court, l.kind, l.comarca, current_date)) as sys,
                 k.id as package, l.id as lawsuit, l.case_id, l.created_at,
                 (select c.number from cases.cases c where c.id = l.case_id) as case_number,
                 (select p.full_name from lawsuits.claimants cl join cases.parties pa on pa.id = cl.party_id
                  join core.people p on p.id = pa.person_id where cl.lawsuit_id = l.id
                  order by cl.position limit 1) as client,
                 (select count(*) from filing.package_items i where i.package_id = k.id) as files,
                 k.status = 'built' and k.hold_rule is not null and cardinality(k.holds) = 0
                   and not exists (select 1 from filing.submissions u where u.package_id = k.id
                                   and u.state in ('reserved', 'sending', 'unknown', 'filed')) as ready,
                 exists (select 1 from filing.submissions u where u.package_id = k.id
                         and u.state in ('reserved', 'sending')) as sending,
                 -- Filed by the court's answer, its receipt still to come; or sent with an answer OneJur could not
                 -- read, which may be at the court: held, since nothing goes again until the lawyer looks.
                 exists (select 1 from filing.submissions u where u.package_id = k.id and u.state = 'filed')
                   and not exists (select 1 from filing.submissions u where u.package_id = k.id
                                   and u.state in ('reserved', 'sending', 'unknown')) as receipt,
                 k.status = 'building' or (k.status = 'built' and k.hold_rule is null) as building,
                 k.status = 'failed' or (k.status = 'built' and cardinality(k.holds) > 0
                   and not exists (select 1 from filing.submissions u where u.package_id = k.id
                                   and u.state in ('reserved', 'sending', 'unknown', 'filed')))
                   or exists (select 1 from filing.submissions u where u.package_id = k.id and u.state = 'unknown')
                      and not exists (select 1 from filing.submissions u where u.package_id = k.id
                                      and u.state in ('reserved', 'sending')) as held,
                 exists (select 1 from lawsuits.lawyers w where w.lawsuit_id = l.id and w.user_id = me) as mine
          from lawsuits.lawsuits l
          left join filing.packages k on k.lawsuit_id = l.id and k.status <> 'cancelled'
          where l.org_id = firm and l.status = 'planned' and l.confirmed_at is not null
            and coalesce(k.system, l.system,
                         private.court_system_on(l.court, l.kind, l.comarca, current_date)) is not null
        ) r
        group by r.court, r.sys
      ) q (x)), '[]'::jsonb),
    'batches', coalesce((select jsonb_agg(jsonb_build_object(
        'id', b.id, 'system_key', b.system_key, 'way', b.way, 'status', b.status, 'turn', b.turn,
        'stopped_reason', b.stopped_reason, 'approved_at', b.approved_at, 'ended_at', b.ended_at,
        'lawyer', (select p.display_name from core.profiles p where p.id = b.user_id), 'mine', b.user_id = me,
        'count', (select count(*) from filing.submissions s where s.batch_id = b.id),
        'filed', (select count(*) from filing.submissions s where s.batch_id = b.id and s.state = 'filed'),
        'waiting_for', b.waiting_for, 'code_kind', b.code_kind, 'asked_at', b.asked_at,
        -- A filing held at the court's summary while OneJur learns the system, for the batch's lawyer's word.
        'held', coalesce((select jsonb_agg(jsonb_build_object(
            'id', s.id, 'summary_file', s.summary_file_id, 'held_at', s.held_at,
            'case_number', (select c.number from cases.cases c join lawsuits.lawsuits l on l.case_id = c.id
                            where l.id = s.lawsuit_id))
            order by s.held_at)
          from filing.submissions s where s.batch_id = b.id and s.state = 'reserved' and s.held_at is not null
            and s.confirmed_at is null), '[]'::jsonb))
        order by b.approved_at desc)
      from filing.batches b
      where b.org_id = firm and (b.status in ('approved', 'running', 'waiting')
                                 or b.ended_at > now() - interval '1 day')), '[]'::jsonb),
    -- Filings whose answer OneJur could not read: the lawyer looks in the court's system and says where they stand.
    'unknown', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'lawsuit', s.lawsuit_id, 'court', l.court, 'case_id', l.case_id,
        'case_number', (select c.number from cases.cases c where c.id = l.case_id), 'sending_at', s.sending_at,
        'mine', coalesce(b.user_id, s.created_by) = me)
        order by s.sending_at)
      from filing.submissions s
      join lawsuits.lawsuits l on l.id = s.lawsuit_id
      left join filing.batches b on b.id = s.batch_id
      where s.org_id = firm and s.state = 'unknown'
        and not exists (select 1 from filing.receipts r where r.lawsuit_id = l.id)), '[]'::jsonb));
end
$$;
