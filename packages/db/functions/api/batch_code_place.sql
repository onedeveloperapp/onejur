-- Where the court's code the lawyer types for their batch is sealed (parity TB-097): the batch waits for it, and the
-- login is their own court login of that system. Answers the firm and the connection; the server seals the code there.
create or replace function api.batch_code_place(p_batch uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado']::core.firm_function[]);
  b filing.batches;
  v_conn uuid;
begin
  select * into b from filing.batches x where x.id = p_batch and x.org_id = firm;
  if not found or b.user_id is distinct from auth.uid() then
    raise exception 'batch_not_found' using errcode = 'P0002';
  end if;
  if b.status <> 'waiting' or b.waiting_for is distinct from 'code' then
    raise exception 'batch_not_asking' using errcode = '22023';
  end if;
  select c.id into v_conn from core.connections c
  join ref.screen_systems s on s.key = private.screen_key_of(b.system_key)
  where c.org_id = firm and c.owner_id = b.user_id and c.custody = 'court_login'
    and c.provider = 'court.' || lower(s.court) || '.' || s.system and c.status in ('connected', 'error')
  order by c.created_at desc limit 1;
  if v_conn is null then
    raise exception 'court_login_missing' using errcode = '22023';
  end if;
  return jsonb_build_object('org_id', firm, 'connection_id', v_conn);
end
$$;
