-- A filing OneJur files while it learns the system reached the court's own summary, nothing sent (parity TB-092): it
-- waits for its lawyer's word in OneJur, over the picture of that screen OneJur's browser kept as a file of the firm.
create or replace function worker.screen_submission_hold(p_submission uuid, p_claim int, p_summary_file uuid)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s filing.submissions;
  b filing.batches;
begin
  select * into s from filing.submissions x where x.id = p_submission for update;
  if not found or s.state <> 'reserved' or s.claims <> p_claim or s.batch_id is null then
    return jsonb_build_object('ok', false, 'code', 'not_working');
  end if;
  update filing.submissions set held_at = now(), updated_at = now(),
    summary_file_id = (select f.id from docs.files f where f.id = p_summary_file and f.org_id = s.org_id
                       and f.purpose = 'filing_screen')
  where id = s.id;
  update filing.batches set status = 'waiting', waiting_for = 'confirmation', turn = 'lawyer', claimed_at = now()
  where id = s.batch_id and status = 'running' returning * into b;
  if b.id is not null then
    perform private.attention_open('filing.batch_waits', b.org_id, 'batch', b.id::text,
      (select l.case_id from lawsuits.lawsuits l where l.id = s.lawsuit_id), b.user_id, now() + interval '30 minutes',
      null, null, jsonb_build_object('waiting_for', 'confirmation'));
    perform private.notify(b.user_id, b.org_id, 'protocolo', 'tribunais.bell.batch_confirm',
      'batch_confirm:' || s.id::text, '{}'::jsonb, '/protocolo');
  end if;
  perform private.record_event('case', (select l.case_id::text from lawsuits.lawsuits l where l.id = s.lawsuit_id),
    s.org_id, 'case.filing_held', jsonb_build_object('submission', s.id, 'batch', s.batch_id));
  return jsonb_build_object('ok', true, 'code', 'confirming');
end
$$;
