-- Whether a built package still has files to sign (parity TB-076): its court's system takes each file already signed
-- (the Projudi of the TJGO, a .p7s) and some file has no signature yet.
create or replace function private.package_needs_signing(p_package uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from filing.packages k
    join lawsuits.lawsuits l on l.id = k.lawsuit_id
    join lateral private.court_system_row(l.court, l.kind, k.system) s on s.signed_files = 'p7s'
    join filing.package_items i on i.package_id = k.id and i.signed_file_id is null
    where k.id = p_package and l.status = 'planned')
$$;
