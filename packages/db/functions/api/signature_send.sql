-- A person of the firm sends an issued paper to be signed (parity CA-049): where the firm asks a person to send
-- (send_signature_papers in approval), or again after a request ended (refused, expired, cancelled, failed or
-- uncertain), always for the version the paper is at. With the second factor, never in a support visit. Returns the
-- envelope reserved; raises paper_not_found, paper_not_issued, signature_live or no_signature_account.
create or replace function api.signature_send(p_paper uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  x docs.case_papers;
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'no_session' using errcode = '42501';
  end if;
  if v_firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  select * into x from docs.case_papers p where p.id = p_paper and p.org_id = v_firm;
  if not found then
    raise exception 'paper_not_found' using errcode = 'P0002';
  end if;
  v_id := private.signature_reserve(x.id, auth.uid());
  perform private.record_audit('docs.signature_asked', x.org_id, 'signature_envelope', v_id::text,
    jsonb_build_object('paper', x.id));
  return v_id;
end
$$;
