-- What a reserved weekly summary is written from (parity TR-080), read by its notice when it is sent: the person's
-- address, the firm's name, the firm's week in numbers as they stand then, and a new link of its own to stop it in
-- one click (core.access_links, purpose weekly_digest_stop, 30 days). Nothing when the person left the firm, no longer
-- decides for it or stopped the summary since it was reserved: the e-mail is then skipped.
create or replace function worker.weekly_digest_read(p_notice bigint) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  n ops.outbound_notices;
  v_user uuid;
  v_email text;
begin
  select * into n from ops.outbound_notices x where x.id = p_notice and x.kind = 'work.weekly_digest';
  if not found or n.org_id is null then
    return null;
  end if;
  v_user := n.subject_id::uuid;
  if not private.gestao_decides_for(n.org_id, v_user)
     or exists (select 1 from core.person_settings s where s.user_id = v_user and not s.weekly_digest) then
    return null;
  end if;
  select u.email into v_email from auth.users u where u.id = v_user and u.deleted_at is null;
  if v_email is null then
    return null;
  end if;
  return jsonb_build_object(
    'email', v_email,
    'firm_name', (select f.name from core.firms f where f.id = n.org_id),
    'facts', private.gestao_week_facts(n.org_id, n.occurrence::date),
    'stop_token', private.access_link_create('weekly_digest_stop', n.org_id, 'person', v_user::text,
      now() + interval '30 days'));
end
$$;
