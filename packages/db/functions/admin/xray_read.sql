-- An X-ray the operator asked (parity TB-035): its state and its counts, never a text.
create or replace function admin.xray_read(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return (select jsonb_build_object('state', x.state, 'counts', x.counts, 'failure', x.failure, 'uf', x.uf,
                                    'number', x.number, 'days', x.days)
          from ops.djen_xrays x where x.id = p_id);
end
$$;
