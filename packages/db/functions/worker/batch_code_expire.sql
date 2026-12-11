-- A batch's code that nobody took within its two minutes is discarded (custody.code_expire, keyed by the batch). One
-- typed again later is a new instant: early, it waits for it. Answers what it did.
create or replace function worker.batch_code_expire(p_batch uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b custody.batch_codes;
begin
  select * into b from custody.batch_codes x where x.batch_id = p_batch for update;
  if b.batch_id is null then
    return 'nothing';
  end if;
  if b.expires_at > now() then
    perform private.enqueue('custody.code_expire', b.batch_id::text, b.org_id, '{}'::jsonb, b.expires_at);
    return 'not_due';
  end if;
  delete from custody.batch_codes x where x.batch_id = b.batch_id;
  return 'expired';
end
$$;
