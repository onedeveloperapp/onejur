-- A person asks OneJur to read a lawsuit's course now (parity TB-061): at once, Projudi's night window aside.
create or replace function api.course_read_now(p_lawsuit uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  l lawsuits.lawsuits;
begin
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit and x.org_id = firm and x.cnj is not null;
  if not found then
    raise exception 'lawsuit_not_found' using errcode = 'P0002';
  end if;
  insert into lawsuits.course_reads (lawsuit_id, org_id, next_at, asked_by) values (l.id, firm, now(), auth.uid())
  on conflict (lawsuit_id) do update set next_at = now(), asked_by = auth.uid();
  perform private.enqueue('lawsuits.read_course', l.id::text, firm);
end
$$;
