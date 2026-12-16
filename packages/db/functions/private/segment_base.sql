-- The people a segment of an area is made from (parity MK-029): each person of the firm who is a party (a claimant or
-- the guardian of one) of a real case of the firm in that area (in any area with none), whose data was not erased;
-- with whether they are a minor (by the birth date, in Brasília's day, or a claimant a guardian represents in any case
-- of the firm: either is enough) and whether they said they do not want the firm's marketing. A test case never counts.
-- A segment takes only the adults who did not say no; the page counts the others apart.
create or replace function private.segment_base(p_firm uuid, p_area uuid)
returns table (person_id uuid, minor boolean, refused boolean)
language sql stable security definer set search_path = ''
as $$
  select p.id,
         (p.birth_date is not null and p.birth_date > (private.brasilia_today() - interval '18 years')::date)
           or exists (select 1 from cases.parties x join cases.parties g on g.guardian_of = x.id
                      where x.person_id = p.id and x.org_id = p_firm),
         p.marketing_off_at is not null
  from core.people p
  where p.org_id = p_firm and p.erased_at is null
    and exists (select 1 from cases.parties x
                join cases.cases c on c.id = x.case_id and c.org_id = p_firm
                where x.person_id = p.id and x.org_id = p_firm and not c.is_test
                  and (p_area is null or c.area_id = p_area))
$$;
