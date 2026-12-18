-- The screen of a court's system OneJur identified for a lawsuit (the user for the owner, 2026-12-18: a court not yet
-- registered is registered on identifying it, in the pattern of the Projudi of TJBA), when ref.screen_systems has none:
-- its name, the address the court's publications gave (ref.court_systems, the DJEN's links), how the lawyer signs in
-- (the Projudi by a code sent by e-mail, the eproc by an app's, the PJe and the e-SAJ by the certificate) and where its
-- screens start, and the ways of the pattern on at once (the owner's word of the same day, migration 0158: before the
-- court's written rules are read): OneJur's browser and the extension where the login is a password, the extension
-- alone where it is the certificate. found_at puts it first in the operator's console, its rules still to read, and
-- the case says so beside the choice of the way. A row already there is never changed, and a system with no address, or
-- 'outro', gets none.
create or replace function private.screen_system_ensure(p_court text, p_system text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_host text;
  v_key text := p_system || '-' || lower(p_court);
begin
  if p_court is null or p_system is null or p_system not in ('projudi', 'eproc', 'pje', 'esaj')
     or v_key !~ '^[a-z]+-[a-z0-9]{3,6}$'
     or exists (select 1 from ref.screen_systems s where s.court = p_court and s.system = p_system) then
    return;
  end if;
  select s.host into v_host from ref.court_systems s
  where s.court = p_court and s.system = p_system and s.host is not null
  order by (s.kind = 'juizado') desc
  limit 1;
  if v_host is null then
    return;
  end if;
  insert into ref.screen_systems (key, court, system, name, host, login_kind, ways, start_path, found_at)
  values (v_key, p_court, p_system,
          case p_system when 'projudi' then 'Projudi' when 'eproc' then 'eproc' when 'pje' then 'PJe' else 'e-SAJ' end
            || ' do ' || p_court,
          v_host,
          case p_system when 'projudi' then 'password_email' when 'eproc' then 'password_app' else 'certificate' end,
          case when p_system in ('projudi', 'eproc') then array['browser', 'extension'] else array['extension'] end::text[],
          case p_system when 'projudi' then '/projudi/' when 'eproc' then '/eproc/' end,
          now())
  on conflict do nothing;
end
$$;
