-- What the step "Perfil" reads (parity ID-035), for a person of the firm at aal2: the draft that waits for approval
-- and the approved profile, each with its version, its examples and when; the writing OneJur owes or the one that
-- failed, with why; the address of the firm's site and whether OneJur read it; whether the firm said how it works,
-- which the first writing waits for; and whether whoever reads may ask and approve (who manages the firm account).
create or replace function api.personality_view()
returns table (
  manages boolean,
  operation_answered boolean,
  draft jsonb,
  approved jsonb,
  writing jsonb,
  site_url text,
  site_read boolean
)
language sql stable security definer set search_path = ''
as $$
  select
    m.role in ('owner', 'admin'),
    exists (select 1 from core.firm_operation o where o.org_id = f.id and o.answered_at is not null),
    (select jsonb_build_object('id', p.id, 'version', p.version, 'profile', p.profile, 'examples', p.examples,
                               'requested_change', p.requested_change, 'at', p.created_at)
     from core.firm_personalities p where p.org_id = f.id and p.status = 'draft'),
    (select jsonb_build_object('id', p.id, 'version', p.version, 'profile', p.profile, 'examples', p.examples,
                               'at', p.approved_at)
     from core.firm_personalities p where p.org_id = f.id and p.status = 'approved'),
    (select jsonb_build_object('status', w.status, 'code', w.code, 'at', w.asked_at)
     from core.personality_writings w where w.org_id = f.id),
    fp.site_url,
    fp.site_read_at is not null
  from core.memberships m
  join core.firms f on f.id = m.org_id
  left join core.firm_profile fp on fp.org_id = f.id
  where m.user_id = auth.uid() and m.org_id = private.firm() and private.aal_ok()
$$;
