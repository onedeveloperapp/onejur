-- The operator answers a person's request without deleting the account (parity OP-A18), with the reason the person
-- reads on their page, on the bell and by e-mail: 8 to 600 characters. Audited, never with the words.
create or replace function admin.decline_deletion(p_request uuid, p_answer text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_answer text := btrim(coalesce(p_answer, ''));
  q core.person_data_requests;
  firm uuid;
  notice bigint;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if char_length(v_answer) not between 8 and 600 then
    raise exception 'answer_invalid' using errcode = '22023';
  end if;
  select * into q from core.person_data_requests x where x.id = p_request for update;
  if q.id is null or q.state <> 'open' or q.user_id is null then
    raise exception 'request_closed' using errcode = 'P0002';
  end if;
  update core.person_data_requests x
  set state = 'declined', answer = v_answer, closed_at = now(), closed_by = auth.uid()
  where x.id = q.id;
  select m.org_id into firm from core.memberships m where m.user_id = q.user_id;
  perform private.notify(q.user_id, firm, 'conta', 'identidade.bell.deletion_declined', 'deletion_declined:' || q.id::text,
    '{}'::jsonb, '/settings/seus-dados');
  notice := private.notice_reserve('core.deletion_declined', null, 'email', 'data_request', q.id::text, q.user_id::text);
  if notice is not null then
    perform private.enqueue('ops.email_send', notice::text, null);
  end if;
  perform private.record_audit('admin.deletion_declined', firm, 'person', q.user_id::text);
end
$$;
