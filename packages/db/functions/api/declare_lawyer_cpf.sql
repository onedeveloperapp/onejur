-- A lawyer declares their own CPF (parity TB-074): a PSC's certificate is taken only when it is this person's. Only for
-- themself, at aal2, never in a support visit; a CPF that does not check is refused.
create or replace function api.declare_lawyer_cpf(p_cpf text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado']::core.firm_function[]);
  v_cpf text := regexp_replace(coalesce(p_cpf, ''), '[^0-9]', '', 'g');
begin
  if not private.cpf_ok(v_cpf) then
    raise exception 'cpf_invalid' using errcode = '22023';
  end if;
  insert into core.lawyer_cpfs as c (user_id, org_id, cpf) values (auth.uid(), firm, v_cpf)
  on conflict (user_id) do update set org_id = excluded.org_id, cpf = excluded.cpf, declared_at = now();
  perform private.record_audit('core.lawyer_cpf_declared', firm, 'person', auth.uid()::text, '{}'::jsonb);
end
$$;
