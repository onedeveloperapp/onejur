-- A new account gets its profile (parity ID-001): the name it was created with, nothing more. The account itself is
-- created by the server from an invitation (D5); this only keeps the profile beside it, the acceptance of the legal
-- texts the sign-up showed (accepted_terms, their ids; parity ID-A01: only the ones in force count) and counts the
-- account (OP-035). A definer: the trigger runs as the sign-in service.
create or replace function private.on_new_user() returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
begin
  insert into core.profiles (id, display_name)
  values (new.id, nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 120), ''))
  on conflict (id) do nothing;
  if jsonb_typeof(new.raw_user_meta_data -> 'accepted_terms') = 'array' then
    perform private.accept_terms(new.id, array(
      select id::uuid from jsonb_array_elements_text(new.raw_user_meta_data -> 'accepted_terms') id
      where id ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' limit 10), 'cadastro');
  end if;
  perform private.usage_event('conta.criada', p_actor => 'pessoa');
  return new;
end
$$;
