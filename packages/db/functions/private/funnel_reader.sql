-- Who reads the Funil (parity MK-001: whoever reads the attendance, any person of the firm; a support visit only
-- reads): a person of the firm at aal2. Returns the firm, or null for anybody else.
create or replace function private.funnel_reader() returns uuid
language sql stable security definer set search_path = ''
as $$
  select case when auth.uid() is not null and private.aal_ok() then private.firm() end
$$;
