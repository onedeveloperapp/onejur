-- Whether the platform's news reach the person by e-mail (parity ID-039). Receipts and the account's notices always
-- do. On the record. Returns changed or unchanged.
create or replace function api.set_my_news(p_on boolean) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  before boolean;
begin
  if uid is null or not private.aal_ok() then
    raise exception 'no_session' using errcode = '42501';
  end if;
  if p_on is null then
    raise exception 'invalid' using errcode = '22023';
  end if;
  select s.news_by_email into before from core.person_settings s where s.user_id = uid for update;
  if coalesce(before, true) = p_on then
    return 'unchanged';
  end if;
  insert into core.person_settings (user_id, news_by_email) values (uid, p_on)
  on conflict (user_id) do update set news_by_email = excluded.news_by_email, updated_at = now();
  perform private.record_audit('core.profile_changed', private.firm(), 'profile', uid::text,
    jsonb_build_object('fields', jsonb_build_array('news_by_email'), 'on', p_on));
  return 'changed';
end
$$;
