-- The firm's list of who goes to a hearing with no account in OneJur (parity TB-050, TB-111), for who looks after the
-- hearings (sócio, advogado, controladoria): each with their WhatsApp, how many scheduled hearings they go to and the
-- next one. Null for anyone else.
create or replace function api.hearing_contacts() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when private.firm() is not null
               and private.firm_function() = any (array['socio', 'advogado', 'controladoria']::core.firm_function[])
    then coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', c.id, 'name', c.name, 'phone', c.phone,
          'goes', (select count(*) from lawsuits.hearings h
                   where h.attendee_contact = c.id and h.org_id = c.org_id and h.status = 'scheduled'),
          'next_at', (select min(h.starts_at) from lawsuits.hearings h
                      where h.attendee_contact = c.id and h.org_id = c.org_id and h.status = 'scheduled'
                        and h.starts_at > now()))
        order by c.name)
      from lawsuits.hearing_contacts c where c.org_id = private.firm()), '[]'::jsonb)
  end
$$;
