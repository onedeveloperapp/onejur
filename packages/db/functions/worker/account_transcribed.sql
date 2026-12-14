-- The transcription of an account done (cases.account_transcribe): its text kept and the order of the case's facts
-- written again with it; or, failed, the account says why and waits for the firm (the order goes on without it when
-- there are others). Only an account still being transcribed. Returns what it did.
create or replace function worker.account_transcribed(p_account uuid, p_outcome text, p_run uuid, p_code text,
  p_text text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  x cases.accounts;
  v_text text := btrim(coalesce(p_text, ''));
begin
  select * into x from cases.accounts a where a.id = p_account for update;
  if not found or x.state <> 'transcribing' then
    return 'nothing';
  end if;
  if p_outcome = 'ready' and char_length(v_text) between 1 and 30000 then
    update cases.accounts set state = 'ready', text = v_text, ready_at = now(), run_id = p_run where id = x.id;
    perform private.record_event('case', x.case_id::text, x.org_id, 'case.account_transcribed',
      jsonb_build_object('account', x.id));
    perform private.record_work('cases.account_transcribed', x.org_id, x.case_id, 'account', x.id::text);
    perform private.account_take(x.case_id);
  else
    update cases.accounts
    set state = 'failed', failed_code = coalesce(nullif(p_code, ''), 'transcription_failed'), run_id = p_run
    where id = x.id;
    perform private.record_event('case', x.case_id::text, x.org_id, 'case.account_not_transcribed',
      jsonb_build_object('account', x.id));
  end if;
  perform private.enqueue('cases.state', x.case_id::text, x.org_id);
  return case when p_outcome = 'ready' then 'ready' else 'failed' end;
end
$$;
