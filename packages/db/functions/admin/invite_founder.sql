-- The operator invites an address to found a firm (D5: a firm enters OneJur only by the operator's invitation until
-- there is a price; parity OP-001). Inviting an address again replaces its open invitation to found. The link comes
-- back at once, to copy, and the e-mail goes through the queue. Valid for founding_invitation_days. Returns the
-- invitation and its token, this once.
create or replace function admin.invite_founder(p_email text, p_firm_name text)
returns table (invitation_id uuid, token text)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  address text := lower(btrim(coalesce(p_email, '')));
  clean text := btrim(coalesce(p_firm_name, ''));
  days int := least(greatest(coalesce((private.knobs() ->> 'founding_invitation_days')::int, 30), 1), 90);
  previous uuid;
  inv uuid;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if address !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    raise exception 'email_invalid' using errcode = '22023';
  end if;
  if char_length(clean) not between 2 and 120 then
    raise exception 'firm_name_invalid' using errcode = '22023';
  end if;
  update core.invitations i set revoked_at = now(), revoked_by = auth.uid()
  where i.kind = 'found' and i.email = address and i.accepted_at is null and i.revoked_at is null
  returning i.id into previous;
  if previous is not null then
    perform private.invitation_close(previous);
  end if;
  insert into core.invitations (kind, email, firm_name, invited_by, expires_at)
  values ('found', address, clean, auth.uid(), now() + make_interval(days => days))
  returning id into inv;
  perform private.record_audit('core.founding_invited', null, 'invitation', inv::text,
    jsonb_build_object('replaced', previous));
  perform private.invitation_notify(inv, null);
  return query select inv, private.invitation_link(inv);
end
$$;
