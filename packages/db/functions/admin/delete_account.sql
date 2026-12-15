-- The operator deletes a person's account (parity OP-016; D10: the deletion by request, carried out by the operator),
-- with the account's e-mail typed again and a reason of 8 to 500 characters: never their own, never another
-- operator's, never the titular of a firm with other people. A person among others leaves and the firm stays, its
-- trail keeping what she did; the only person of a firm takes the firm with her, its trail included (the erasure lets
-- the trail's rows go, private.audit_append_only).
-- The provider first: while the firm that goes has a subscription in course, the call answers which one, deleting
-- nothing; the server ends it at the provider and calls again naming it in p_ended, so nothing is deleted while the
-- provider could still charge, and a refusal there deletes nothing. The firm's files are named to the queue in the
-- same transaction (ops.storage_remove, with no firm: the firm is gone when it runs), and the bytes go once no row
-- names them, with the hourly net behind. The login's own rows (sessions, factors, identities) go with the account,
-- the trail of entries stays for its keep (D10), and the platform's trail keeps the act with the reason and the
-- counts, the e-mail only as a hash, which answers "was this address deleted?" without keeping it.
-- Returns {outcome: 'end_subscription', subscription} or {outcome: 'deleted', firm, files}, the firm 'deleted', 'kept'
-- or 'none'. A request of the person's still open (core.person_data_requests) closes as done, with nothing of them on
-- it, and the person is told by e-mail, whose address leaves the notice once it is sent (worker.notice_done).
-- The copy outside the vendor gets a line of ids and instant for the account and for the firm that went with it
-- (private.erasure_line, docs/PLANO.md 4.8), so a restore from an older copy deletes them again before any read.
create or replace function admin.delete_account(p_user uuid, p_email text, p_reason text, p_ended uuid default null)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  reason text := btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g'));
  facts jsonb;
  firm uuid;
  goes boolean;
  sub jsonb;
  files integer := 0;
  counts jsonb := '{}'::jsonb;
  request uuid;
  notice bigint;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if char_length(reason) not between 8 and 500 then
    raise exception 'reason_invalid' using errcode = '22023';
  end if;
  if p_user is null or p_user = auth.uid() then
    raise exception 'act_self' using errcode = '42501';
  end if;
  perform 1 from auth.users u where u.id = p_user for update;
  if not found then
    raise exception 'person_not_found' using errcode = 'P0002';
  end if;
  -- The firm is held, so nobody joins it or leaves it between the count and the deletion.
  select m.org_id into firm from core.memberships m where m.user_id = p_user;
  if firm is not null then
    perform 1 from core.firms f where f.id = firm for update;
  end if;
  facts := private.account_deletion_facts(p_user);
  if facts ->> 'refusal' is not null then
    raise exception '%', facts ->> 'refusal' using errcode = '42501';
  end if;
  if lower(btrim(coalesce(p_email, ''))) is distinct from facts ->> 'email' then
    raise exception 'email_mismatch' using errcode = '22023';
  end if;
  goes := coalesce((facts -> 'firm' ->> 'goes')::boolean, false);
  sub := facts -> 'subscription';
  if goes and sub is not null and (sub ->> 'id')::uuid is distinct from p_ended then
    return jsonb_build_object('outcome', 'end_subscription', 'subscription', sub);
  end if;

  if goes then
    select count(*)::int into files from docs.files f where f.org_id = firm;
    perform private.enqueue('ops.storage_remove', f.bucket || ':' || f.path, null,
      jsonb_build_object('bucket', f.bucket, 'path', f.path))
    from docs.files f where f.org_id = firm;
    counts := jsonb_build_object(
      'files', files,
      'invitations', (select count(*) from core.invitations i where i.org_id = firm),
      'subscriptions', (select count(*) from billing.subscriptions s where s.org_id = firm),
      'invoices', (select count(*) from billing.invoices i where i.org_id = firm),
      'audit_events', (select count(*) from ops.audit_events a where a.org_id = firm));
    perform set_config('app.erasure', 'on', true);
    delete from core.firms f where f.id = firm;
    perform set_config('app.erasure', 'off', true);
  elsif firm is not null then
    perform private.mark_firm(firm, 'equipe');
  end if;
  update core.person_data_requests q
  set state = 'done', closed_at = now(), closed_by = auth.uid(), note = null
  where q.user_id = p_user and q.state = 'open'
  returning q.id into request;
  if request is not null then
    notice := private.notice_reserve('core.account_deleted', null, 'email', 'data_request', request::text, 'person', '',
      jsonb_build_object('to', facts ->> 'email'));
    perform private.enqueue('ops.email_send', notice::text, null);
  end if;
  delete from auth.users u where u.id = p_user;
  if goes then
    perform private.erasure_line('firm', firm, null);
  end if;
  perform private.erasure_line('account', firm, p_user);

  if firm is not null and not goes then
    perform private.record_audit('core.member_account_deleted', firm, 'person', p_user::text,
      jsonb_build_object('role', facts -> 'firm' ->> 'role'));
  end if;
  perform private.record_audit('admin.account_deleted', null, 'person', p_user::text,
    jsonb_build_object(
      'email_sha256', encode(sha256(convert_to(facts ->> 'email', 'UTF8')), 'hex'),
      'reason', reason,
      'firm', case when firm is null then 'none' when goes then 'deleted' else 'kept' end,
      'subscription_ended', case when goes and sub is not null then sub ->> 'provider' end,
      'counts', counts));
  return jsonb_build_object('outcome', 'deleted',
    'firm', case when firm is null then 'none' when goes then 'deleted' else 'kept' end, 'files', files);
end
$$;
