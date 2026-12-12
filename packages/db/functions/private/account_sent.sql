-- An account that came (parity CA-030): written, it is ready and the order of the case's facts is written again with
-- it; an audio whose bytes came is transcribed first (cases.account_transcribe, on the interactive lane, which waits
-- for the measure). On the record and on the case's timeline, by who sent it. Returns its state.
create or replace function private.account_sent(p_account uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  x cases.accounts;
  f docs.files;
begin
  select * into x from cases.accounts a where a.id = p_account for update;
  if x.kind = 'audio' then
    select * into f from docs.files y where y.id = x.file_id for update;
    if f.state = 'reserved' and f.reserved_until <= now() then
      raise exception 'reservation_expired' using errcode = '22023';
    end if;
    if f.state = 'reserved' then
      update docs.files set finished_at = coalesce(finished_at, now()) where id = f.id;
      perform private.enqueue('docs.file_measure', f.id::text, f.org_id, '{}'::jsonb, now());
    end if;
    update cases.accounts set state = 'transcribing' where id = x.id;
    perform private.enqueue('cases.account_transcribe', x.id::text, x.org_id, '{}'::jsonb, now());
  else
    perform private.account_take(x.case_id);
  end if;
  perform private.record_audit('cases.account_sent', x.org_id, 'account', x.id::text,
    jsonb_build_object('kind', x.kind, 'source', x.source));
  perform private.record_event('case', x.case_id::text, x.org_id, 'case.account_sent',
    jsonb_build_object('account', x.id, 'kind', x.kind));
  perform private.enqueue('cases.state', x.case_id::text, x.org_id);
  return case when x.kind = 'audio' then 'transcribing' else 'ready' end;
end
$$;
