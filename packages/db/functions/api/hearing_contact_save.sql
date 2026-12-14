-- Corrects the name or the WhatsApp of someone of the firm's list of who goes to a hearing with no account (parity
-- TB-111): the hearings they go to keep them, and the next guide goes to the number corrected.
create or replace function api.hearing_contact_save(p_contact uuid, p_name text, p_phone text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  v_name text := btrim(coalesce(p_name, ''));
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
begin
  if char_length(v_phone) in (10, 11) then
    v_phone := '55' || v_phone;
  end if;
  if char_length(v_name) not between 2 and 120 or v_phone !~ '^55[1-9][0-9]{9,10}$' then
    raise exception 'attendee_contact' using errcode = '22023';
  end if;
  if exists (select 1 from lawsuits.hearing_contacts c where c.org_id = firm and c.phone = v_phone and c.id <> p_contact) then
    raise exception 'contact_phone_taken' using errcode = '23505';
  end if;
  update lawsuits.hearing_contacts set name = v_name, phone = v_phone where id = p_contact and org_id = firm;
  if not found then
    raise exception 'attendee_not_found' using errcode = 'P0002';
  end if;
  perform private.record_audit('lawsuits.hearing_contact_saved', firm, 'hearing_contact', p_contact::text, '{}'::jsonb);
end
$$;
