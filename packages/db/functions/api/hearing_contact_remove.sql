-- Takes someone off the firm's list of who goes to a hearing with no account (parity TB-111): never while a scheduled
-- hearing has them going, which is changed first on the hearing; the hearings already held keep their name in the
-- record only by the audit.
create or replace function api.hearing_contact_remove(p_contact uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
begin
  if not exists (select 1 from lawsuits.hearing_contacts c where c.id = p_contact and c.org_id = firm) then
    raise exception 'attendee_not_found' using errcode = 'P0002';
  end if;
  if exists (select 1 from lawsuits.hearings h where h.attendee_contact = p_contact and h.org_id = firm
             and h.status = 'scheduled') then
    raise exception 'contact_goes' using errcode = '22023';
  end if;
  delete from lawsuits.hearing_contacts where id = p_contact and org_id = firm;
  perform private.record_audit('lawsuits.hearing_contact_removed', firm, 'hearing_contact', p_contact::text, '{}'::jsonb);
end
$$;
