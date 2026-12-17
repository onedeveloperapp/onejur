-- What a firm and its people still owe of their setups (docs/PLANO.md F1; parity ID-027 to ID-029), each a fact of the
-- database, never a click: the one source the writes' refresh (private.setup_refresh) and the hourly predicates of the
-- kinds (private.setup_due) read, so they cannot disagree. The firm's steps are of the firm (subject setup_step, the
-- step's key); a person's items are theirs (subject person, for_user).
--   core.setup_signer     nobody signs what OneJur prepares: no signer who is a partner or a lawyer of the firm with
--                         a registration at the bar;
--   core.setup_office     the firm never said where it is (the address of the power of attorney);
--   core.setup_operation  the firm never said how it works, or has no area;
--   core.setup_team       the firm does not work alone and has nobody else, joined or invited;
--   core.setup_filing     who decides for the firm never said the ways its lawyers may file by (filing.firm_settings,
--                         parity TB-110): until then every way is open to them;
--   core.setup_personality the firm has no approved profile (ID-035): shown only once there is something for the
--                         person to do, a draft to read or a writing that failed, never while OneJur writes;
--   core.setup_area_scripts an own area of the firm (served by no module) has no script in force, or the firm has no
--                         area at all (ID-036): shown, as the profile's, only with a draft to read or a writing that
--                         failed;
--   core.setup_signature  the firm has no signature account connected (private.signature_account): the power of
--                         attorney a case issues could not go to its client to be signed;
--   core.setup_channel    the firm has no active WhatsApp number (the owner, 2026-11-20: the channel is the setup's last
--                         step), so no case can arrive by it; a simulated number counts only while the operator keeps
--                         the firm's simulators on;
--   core.my_whatsapp      the person never gave their own WhatsApp (required: the owner, 2026-11-14);
--   core.my_bar           a partner or a lawyer with no registration at the bar;
--   core.my_filing        a partner or a lawyer who never said how they file (no filing.lawyer_ways row of theirs in the
--                         firm, parity TB-110), where a court of the firm's states or of their registrations has a
--                         system OneJur files on by its screen (ref.screen_systems; none of them, nothing is asked:
--                         settings-setup-5): the step "Como você protocola" writes one for each court's system it
--                         asks about, by hand included; a system met later is asked in place (filing.way_to_choose).
-- While a setup was never answered it is on the screen in place of the home, step by step, so its lines wait unseen
-- (shows_from infinity) and show once it is answered: the firm's since it was founded, a person's since they joined.
-- Who manages the firm answers their own setup with the firm's.
create or replace function private.setup_owed(p_org uuid)
returns table (kind text, subject_type text, subject_id text, for_user uuid, since timestamptz, shows_from timestamptz)
language sql stable security definer set search_path = ''
as $$
  with firm as (
    select f.id, f.created_at,
           case when f.setup_answered_at is null then 'infinity'::timestamptz else f.created_at end as shows
    from core.firms f
    where f.id = p_org
  ),
  people as (
    select m.user_id, m.firm_function, m.created_at,
           case when m.setup_answered_at is not null
                  or (m.role in ('owner', 'admin') and f.setup_answered_at is not null)
                then m.created_at else 'infinity'::timestamptz end as shows
    from core.memberships m
    join core.firms f on f.id = m.org_id
    where m.org_id = p_org
  )
  select 'core.setup_signer', 'setup_step', 'assina', null::uuid, firm.created_at, firm.shows
  from firm
  where not exists (
    select 1 from core.firm_signers s
    join core.memberships m on m.user_id = s.user_id and m.org_id = s.org_id
    where s.org_id = firm.id and m.firm_function in ('socio', 'advogado')
      and exists (select 1 from core.bar_registrations b where b.user_id = s.user_id)
  )
  union all
  select 'core.setup_office', 'setup_step', 'escritorio', null::uuid, firm.created_at, firm.shows
  from firm
  where not exists (select 1 from core.firm_profile p where p.org_id = firm.id and p.postal_code is not null)
  union all
  select 'core.setup_operation', 'setup_step', 'operacao', null::uuid, firm.created_at, firm.shows
  from firm
  where not exists (select 1 from core.firm_operation o where o.org_id = firm.id and o.answered_at is not null)
     or not exists (select 1 from core.firm_areas a where a.org_id = firm.id and a.removed_at is null)
  union all
  select 'core.setup_team', 'setup_step', 'equipe', null::uuid, firm.created_at, firm.shows
  from firm
  where not exists (select 1 from core.firm_operation o where o.org_id = firm.id and o.works_alone)
    and (select count(*) from core.memberships m where m.org_id = firm.id) < 2
    and not exists (
      select 1 from core.invitations i
      where i.org_id = firm.id and i.kind = 'join' and i.accepted_at is null and i.revoked_at is null
        and i.expires_at > now()
    )
  union all
  select 'core.setup_filing', 'setup_step', 'protocolo', null::uuid, firm.created_at, firm.shows
  from firm
  where not exists (select 1 from filing.firm_settings s where s.org_id = firm.id)
  union all
  select 'core.setup_personality', 'setup_step', 'perfil', null::uuid, firm.created_at,
         case when exists (select 1 from core.firm_personalities p where p.org_id = firm.id and p.status = 'draft')
                or exists (select 1 from core.personality_writings w where w.org_id = firm.id and w.status = 'failed')
              then firm.shows else 'infinity'::timestamptz end
  from firm
  where not exists (select 1 from core.firm_personalities p where p.org_id = firm.id and p.status = 'approved')
  union all
  select 'core.setup_area_scripts', 'setup_step', 'roteiros', null::uuid, firm.created_at,
         case when exists (
                select 1 from core.firm_areas a
                left join ref.law_areas l on l.key = a.law_area
                where a.org_id = firm.id and a.removed_at is null and l.module_key is null
                  and (exists (select 1 from core.area_scripts s where s.area_id = a.id and s.status = 'draft')
                       or exists (select 1 from core.area_script_writings w
                                  where w.area_id = a.id and w.status = 'failed')))
              then firm.shows else 'infinity'::timestamptz end
  from firm
  where not exists (select 1 from core.firm_areas a where a.org_id = firm.id and a.removed_at is null)
     or exists (
       select 1 from core.firm_areas a
       left join ref.law_areas l on l.key = a.law_area
       where a.org_id = firm.id and a.removed_at is null and l.module_key is null
         and not exists (select 1 from core.area_scripts s where s.area_id = a.id and s.status = 'published'))
  union all
  select 'core.setup_signature', 'setup_step', 'assinatura', null::uuid, firm.created_at, firm.shows
  from firm
  where not exists (select 1 from private.signature_account(firm.id))
  union all
  select 'core.setup_channel', 'setup_step', 'canais', null::uuid, firm.created_at, firm.shows
  from firm
  where not exists (
    select 1 from msg.numbers n
    where n.org_id = firm.id and n.state = 'active'
      and (n.provider <> 'simulator' or private.firm_stand_ins(firm.id)))
  union all
  select 'core.my_whatsapp', 'person', p.user_id::text, p.user_id, p.created_at, p.shows
  from people p
  where not exists (
    select 1 from core.person_settings s where s.user_id = p.user_id and s.whatsapp is not null
  )
  union all
  select 'core.my_bar', 'person', p.user_id::text, p.user_id, p.created_at, p.shows
  from people p
  where p.firm_function in ('socio', 'advogado')
    and not exists (select 1 from core.bar_registrations b where b.user_id = p.user_id)
  union all
  select 'core.my_filing', 'person', p.user_id::text, p.user_id, p.created_at, p.shows
  from people p
  where p.firm_function in ('socio', 'advogado')
    and not exists (select 1 from filing.lawyer_ways w where w.user_id = p.user_id and w.org_id = p_org)
    and exists (
      select 1 from ref.screen_systems s
      join ref.courts c on c.acronym = s.court
      where c.ufs && array(
        select unnest(o.states) from core.firm_operation o where o.org_id = p_org
        union
        select b.uf from core.bar_registrations b where b.user_id = p.user_id))
$$;
