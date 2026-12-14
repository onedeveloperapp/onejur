-- What a reserved e-mail of the morning is written from (parity TR-044), read by its notice when it is sent: the
-- person's address, the firm's name, whether they read the whole firm, the items of the day and the next two, and a
-- new link of its own to stop it in one click (core.access_links, purpose morning_email_stop, 30 days). Nothing when
-- the person left the firm or stopped the e-mail since it was reserved: the e-mail is then skipped.
create or replace function worker.morning_email_read(p_notice bigint) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  n ops.outbound_notices;
  v_user uuid;
  v_day date;
  v_email text;
begin
  select * into n from ops.outbound_notices x where x.id = p_notice and x.kind = 'work.morning_email';
  if not found or n.org_id is null then
    return null;
  end if;
  v_user := n.subject_id::uuid;
  v_day := n.occurrence::date;
  if not exists (select 1 from core.memberships m where m.org_id = n.org_id and m.user_id = v_user)
     or exists (select 1 from core.person_settings s where s.user_id = v_user and not s.morning_email) then
    return null;
  end if;
  select u.email into v_email from auth.users u where u.id = v_user and u.deleted_at is null;
  if v_email is null then
    return null;
  end if;
  return jsonb_build_object(
    'email', v_email,
    'firm_name', (select f.name from core.firms f where f.id = n.org_id),
    'day', v_day,
    'user_id', v_user,
    'whole_firm', private.agenda_whole_firm(n.org_id, v_user),
    'items', private.agenda_items(n.org_id, v_day, v_day + 2, false),
    'stop_token', private.access_link_create('morning_email_stop', n.org_id, 'person', v_user::text,
      now() + interval '30 days'));
end
$$;
