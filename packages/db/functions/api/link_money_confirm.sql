-- The client says on their link they received a part passed on to them, or paid by the court (FI-064): once, on the
-- case's timeline as the client's, and the case's notices are asked again, for OneJur's thanks in the firm's name with
-- the referral ask (MK-034). A part of another person, or not passed on, is not found.
create or replace function api.link_money_confirm(p_token text, p_share uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s cases.client_link_state := private.client_link_open(p_token);
  v_person uuid := (select x.person_id from cases.parties x where x.id = s.party_id);
begin
  update fin.shares x set client_confirmed_at = coalesce(x.client_confirmed_at, now())
  where x.id = p_share and x.case_id = s.case_id and x.status in ('paid', 'direct')
    and (x.person_id = v_person
         or (x.minor and exists (select 1 from cases.parties g where g.guardian_of = x.party_id
                                 and g.person_id = v_person)));
  if not found then
    raise exception 'share_not_found' using errcode = 'P0002';
  end if;
  perform private.record_audit('fin.client_confirmed', s.org_id, 'share', p_share::text, '{}'::jsonb);
  perform private.record_event('case', s.case_id::text, s.org_id, 'case.money_confirmed',
    jsonb_build_object('share', p_share));
  perform private.enqueue('msg.client_notice', s.case_id::text, s.org_id);
end
$$;
