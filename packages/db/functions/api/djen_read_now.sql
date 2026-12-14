-- "Ler o DJEN agora" (parity TB-023): the readings of the firm's registrations (or of one) are due now.
create or replace function api.djen_read_now(p_registration uuid default null) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  n int;
begin
  insert into lawsuits.djen_reads (registration_id, org_id)
  select b.id, firm from core.bar_registrations b join core.memberships m on m.user_id = b.user_id and m.org_id = firm
  on conflict do nothing;
  update lawsuits.djen_reads set next_at = now(), asked_by = auth.uid()
  where org_id = firm and (p_registration is null or registration_id = p_registration);
  get diagnostics n = row_count;
  perform private.enqueue('lawsuits.djen_capture', r.registration_id::text || ':' || r.org_id::text, r.org_id,
    jsonb_build_object('registration', r.registration_id), now())
  from lawsuits.djen_reads r where r.org_id = firm and (p_registration is null or r.registration_id = p_registration);
  perform private.record_audit('lawsuits.djen_read_asked', firm, 'firm', firm::text, jsonb_build_object('count', n));
  return n;
end
$$;
