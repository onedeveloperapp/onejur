-- The function of auth.uid() in its firm (socio, advogado, controladoria, atendimento), or null. A definer.
create or replace function private.firm_function() returns core.firm_function
language sql stable security definer set search_path = ''
as $$
  select m.firm_function from core.memberships m where m.user_id = auth.uid()
$$;
