-- The lawsuits of a case (parity TB-016), for a person of the firm at aal2: each with its status, number, court and its
-- name, comarca, unit, kind, forum, the opposing parties (the first, and all of them in order), the subject, what OneJur's plan left to check and whether a
-- person confirmed it, the court's system and who named it with the court's other systems (TB-A04), its claimants
-- (name, why they are there, priority, value, free justice) and its lawyers (name and registrations); with the state
-- courts and the firm's lawyers who may sign, and whether the reader may edit. Null for no case.
create or replace function api.case_lawsuits(p_case uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'can_edit', private.firm_function() in ('socio', 'advogado', 'controladoria')
                and current_setting('app.visit', true) is distinct from 'on',
    'lawsuits', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', l.id, 'status', l.status, 'cnj', l.cnj, 'court', l.court,
          'court_name', (select r.name from ref.courts r where r.acronym = l.court), 'comarca', l.comarca,
          'unit', l.unit, 'kind', l.kind, 'forum_basis', l.forum_basis, 'forum_city', l.forum_city,
          'forum_uf', l.forum_uf, 'forum_reason', l.forum_reason, 'opponent_name', l.opponent_name,
          'opponent_doc', l.opponent_doc,
          'opponents', private.lawsuit_opponents(l.opponent_name, l.opponent_doc, l.other_opponents),
          'subject', l.subject, 'family', l.family, 'origin', l.origin,
          'system', l.system, 'system_approved_at', l.system_approved_at, 'system_refused_reason', l.system_refused_reason,
          'system_alone', l.system_approved_at is not null and l.system_approved_by is null,
          'system_name', (select s.name from ref.screen_systems s where s.court = l.court and s.system = l.system),
          'system_by', l.system_by,
          -- The systems of the lawsuit's court a person may name for it (TB-A04), each by the court's name for it.
          'systems', coalesce((select jsonb_agg(jsonb_build_object('system', x.system, 'name',
                                  (select z.name from ref.screen_systems z where z.court = l.court and z.system = x.system))
                                order by x.system)
                               from (select s.system from ref.court_systems s where s.court = l.court
                                     union
                                     select c.system from ref.court_system_comarcas c where c.court = l.court) x),
                              '[]'::jsonb),
          'unit_by', l.unit_by, 'class_name', l.class_name, 'class_by', l.class_by,
          'class_confirmed_at', l.class_confirmed_at,
          'area_case', (select c.area_id is not null from cases.cases c where c.id = l.case_id),
          'to_check', coalesce(l.plan -> 'to_check', '[]'::jsonb), 'confirmed_at', l.confirmed_at,
          'confirmed_by', (select p.display_name from core.profiles p where p.id = l.confirmed_by),
          'filed_on', l.filed_on,
          'claimants', coalesce((
            select jsonb_agg(jsonb_build_object('party_id', k.party_id, 'name', pe.full_name, 'reason', k.reason,
                                                'priority', k.priority, 'claim_cents', k.claim_cents,
                                                'free_justice', k.free_justice) order by k.position)
            from lawsuits.claimants k join cases.parties pa on pa.id = k.party_id
            join core.people pe on pe.id = pa.person_id
            where k.lawsuit_id = l.id), '[]'::jsonb),
          'lawyers', coalesce((
            select jsonb_agg(jsonb_build_object('user_id', w.user_id, 'name', pr.display_name,
              'registrations', coalesce((select jsonb_agg('OAB/' || b.uf || ' ' || b.number order by b.kind, b.uf)
                                          from core.bar_registrations b where b.user_id = w.user_id), '[]'::jsonb))
                             order by w.position)
            from lawsuits.lawyers w join core.profiles pr on pr.id = w.user_id
            where w.lawsuit_id = l.id), '[]'::jsonb))
        order by l.created_at, l.id)
      from lawsuits.lawsuits l where l.case_id = c.id), '[]'::jsonb),
    'courts', coalesce((select jsonb_agg(jsonb_build_object('acronym', r.acronym, 'name', r.name) order by r.uf)
                        from ref.courts r where r.justice = 'estadual'), '[]'::jsonb),
    'may_sign', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', me.user_id, 'name', pr.display_name) order by pr.display_name)
      from core.memberships me join core.profiles pr on pr.id = me.user_id
      where me.org_id = c.org_id and exists (select 1 from core.bar_registrations b where b.user_id = me.user_id)),
      '[]'::jsonb))
  from cases.cases c
  where c.id = p_case and c.org_id = private.firm() and auth.uid() is not null and private.aal_ok()
$$;
